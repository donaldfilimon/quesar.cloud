//! The WDBX ledgers (`commerce-wdbx.server.ts`): one private directory per
//! invoice under the store root, each written only by running the native
//! binary (`wdbx typed inspect` and `wdbx typed commit`). No shell is involved.
//!
//! The file system calls here are a few local metadata operations beside a
//! child process, so they are made directly rather than on a blocking pool.

use std::fs;
use std::io::{self, Write};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use rand::RngCore;
use rand::rngs::OsRng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncRead, AsyncReadExt};
use tokio::process::Command;
use tokio::time::sleep;

use super::{CommerceError, is_absolute};

/// Listing reads every invoice, so there may only be so many.
const CAPACITY: usize = 1000;
const VALUE_MAX: usize = 8192;
const ATTEMPTS: u32 = 8;
const LOCK_ATTEMPTS: u32 = 50;
const PAUSE: Duration = Duration::from_millis(20);
const INSPECTION_MAX: usize = 8 * 1024 * 1024;
const COMMIT_OUTPUT_MAX: usize = 1024 * 1024;
const KEY: &str = "invoice";
const DELETED: &str = "account-deleted";
/// The largest integer JavaScript, and so the other writer, holds exactly.
const SAFE_INTEGER: i64 = (1 << 53) - 1;

/// Where the native binary and its files are.
#[derive(Debug, Clone)]
pub struct WdbxOptions {
    binary: PathBuf,
    directory: PathBuf,
    config: PathBuf,
    host_key: PathBuf,
}

impl WdbxOptions {
    /// `Some` only when all four are absolute paths. `lookup` must answer the
    /// values exactly as set, not trimmed.
    pub fn from_lookup<'a>(lookup: impl Fn(&str) -> Option<&'a str>) -> Option<Self> {
        let path = |name| lookup(name).filter(|v| is_absolute(v)).map(PathBuf::from);
        Some(Self {
            binary: path("WDBX_BINARY")?,
            directory: path("WDBX_COMMERCE_DIRECTORY")?,
            config: path("WDBX_COMMERCE_CONFIG")?,
            host_key: path("WDBX_COMMERCE_HOST_KEY")?,
        })
    }
}

#[derive(Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
struct Grant {
    principal: [u8; 32],
    role: String,
    writer: [u8; 16],
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Epoch {
    policy: [u8; 32],
    consent: [u8; 32],
    valid_from: i64,
    valid_until: i64,
    grants: [Grant; 1],
}

/// `wdbx-typed-host-config-v1`.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct HostConfig {
    schema: String,
    namespace: [u8; 32],
    current: Epoch,
    history: Vec<Epoch>,
}

/// The part of `wdbx-typed-inspection-v1` that is used.
#[derive(Deserialize)]
struct Inspection {
    schema: String,
    namespace: String,
    frontier: Vec<Head>,
    rows: Vec<Row>,
}

#[derive(Deserialize)]
struct Head {
    writer_id: String,
    sequence: u64,
}

#[derive(Deserialize)]
struct Row {
    current: bool,
    conflict_ids: Vec<String>,
    mutation: Mutation,
}

#[derive(Serialize, Deserialize)]
struct Mutation {
    kv: KeyValue,
}

#[derive(Serialize, Deserialize)]
struct KeyValue {
    key: String,
    value: String,
}

#[derive(Serialize)]
struct Authorization<'a> {
    allowed: bool,
    writer_allowed: bool,
    principal: &'a [u8; 32],
    role: &'a str,
    namespace: &'a [u8; 32],
    policy: &'a [u8; 32],
    consent: &'a [u8; 32],
}

#[derive(Serialize)]
struct Transaction<'a> {
    writer: &'a [u8; 16],
    sequence: u64,
    nonce: [u8; 32],
    observed: Vec<Observed<'a>>,
    mutations: [Mutation; 1],
}

#[derive(Serialize)]
struct Observed<'a> {
    writer: &'a [u8; 16],
    sequence: u64,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn sha256_hex(text: &str) -> String {
    hex(&Sha256::digest(text))
}

/// Whether `name` can be a ledger's directory: a lower-case UUID, so no other
/// text ever reaches a path.
fn is_ledger(name: &str) -> bool {
    name.len() == 36
        && name.bytes().enumerate().all(|(at, byte)| match at {
            8 | 13 | 18 | 23 => byte == b'-',
            _ => matches!(byte, b'0'..=b'9' | b'a'..=b'f'),
        })
}

/// A UUID-shaped name for `parts`, derived as the TypeScript derives it.
pub(super) fn derived_id(parts: &[&str]) -> String {
    let hex = sha256_hex(&serde_json::to_string(parts).unwrap_or_default());
    format!(
        "{}-{}-4{}-a{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[13..16],
        &hex[17..20],
        &hex[20..32]
    )
}

fn io_failure(what: &'static str) -> impl Fn(io::Error) -> CommerceError {
    // The kind only: the message can name a path.
    move |error| {
        tracing::error!(kind = ?error.kind(), what, "commerce store failure");
        CommerceError::Operator(what)
    }
}

/// A real directory that only its owner can enter.
fn require_private(path: &Path) -> Result<(), CommerceError> {
    const WHAT: &str = "WDBX requires a private dedicated directory.";
    let stat = fs::symlink_metadata(path).map_err(io_failure(WHAT))?;
    if !stat.is_dir() || stat.mode() & 0o077 != 0 {
        return Err(CommerceError::Operator(WHAT));
    }
    Ok(())
}

fn make_private(path: &Path) -> io::Result<()> {
    fs::DirBuilder::new().mode(0o700).create(path)
}

/// As [`make_private`], unless it is already there; checked either way.
fn ensure_private(path: &Path) -> Result<(), CommerceError> {
    match make_private(path) {
        Err(error) if error.kind() != io::ErrorKind::AlreadyExists => {
            Err(io_failure("A commerce directory could not be made.")(error))
        }
        _ => require_private(path),
    }
}

/// A lock that every process on the host respects: a directory, whose creation
/// is atomic. Nothing takes over a stale one; that is for the operator.
struct DirLock(PathBuf);

impl DirLock {
    async fn acquire(path: PathBuf) -> Result<Self, CommerceError> {
        for _ in 0..LOCK_ATTEMPTS {
            match make_private(&path) {
                Ok(()) => return Ok(Self(path)),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => sleep(PAUSE).await,
                Err(error) => return Err(io_failure("A commerce lock could not be made.")(error)),
            }
        }
        Err(CommerceError::Busy)
    }
}

impl Drop for DirLock {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir(&self.0) {
            tracing::error!(kind = ?error.kind(), "a commerce lock could not be released");
        }
    }
}

/// The two input files of one commit, removed afterwards.
struct Request(PathBuf);

impl Request {
    fn create(root: &Path) -> Result<Self, CommerceError> {
        let path = root.join(format!(".request-{}", uuid::Uuid::new_v4().simple()));
        make_private(&path).map_err(io_failure("A commerce request could not be written."))?;
        Ok(Self(path))
    }

    fn write(&self, name: &str, body: &impl Serialize) -> Result<PathBuf, CommerceError> {
        let failed = io_failure("A commerce request could not be written.");
        let path = self.0.join(name);
        let body = serde_json::to_vec(body).map_err(|error| failed(error.into()))?;
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&path)
            .and_then(|mut file| file.write_all(&body))
            .map_err(failed)?;
        Ok(path)
    }
}

impl Drop for Request {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.0) {
            tracing::error!(kind = ?error.kind(), "a commerce request could not be removed");
        }
    }
}

/// What the binary did when it did not succeed. Its words are never logged:
/// they can name paths.
struct CommandFailure {
    kind: &'static str,
    stderr: Vec<u8>,
}

impl CommandFailure {
    /// Another process was writing, so nothing happened.
    fn is_contention(&self) -> bool {
        let stderr = String::from_utf8_lossy(&self.stderr);
        stderr.contains("WriterBusy") || stderr.contains("WouldBlock")
    }
}

async fn read_capped(
    from: Option<impl AsyncRead + Unpin>,
    into: &mut Vec<u8>,
    max: usize,
) -> Result<(), &'static str> {
    let Some(from) = from else { return Ok(()) };
    let read = from.take(max as u64 + 1).read_to_end(into).await;
    read.map_err(|_| "unreadable output")?;
    if into.len() > max {
        return Err("too much output");
    }
    Ok(())
}

/// What a change does to the stored value.
pub(super) struct Change<T> {
    /// `None` leaves it as it is.
    pub value: Option<String>,
    pub result: T,
}

enum Attempt {
    /// Nothing was confirmed; read the ledger again and decide again.
    Retry,
    Stop(CommerceError),
}

impl From<CommerceError> for Attempt {
    fn from(error: CommerceError) -> Self {
        Self::Stop(error)
    }
}

/// The invoice ledgers under one directory.
#[derive(Debug, Clone)]
pub struct WdbxStore {
    options: WdbxOptions,
    /// How long one run of the binary may take.
    pub timeout: Duration,
    /// `None` for the account ledgers, which nothing lists.
    capacity: Option<usize>,
}

impl WdbxStore {
    pub fn new(options: WdbxOptions) -> Self {
        Self {
            options,
            timeout: Duration::from_secs(10),
            capacity: Some(CAPACITY),
        }
    }

    /// Read again for every operation, as an operator may rotate its epoch.
    fn host_config(&self) -> Result<HostConfig, CommerceError> {
        const INVALID: &str = "The WDBX host configuration is not valid.";
        require_private(&self.options.directory)?;
        let text = fs::read(&self.options.config)
            .map_err(io_failure("The WDBX host configuration is unreadable."))?;
        let config: HostConfig =
            serde_json::from_slice(&text).map_err(|_| CommerceError::Operator(INVALID))?;
        let grant = &config.current.grants[0];
        let epochs = || config.history.iter().chain([&config.current]);
        let bounds_valid = epochs().all(|epoch| {
            let safe = -SAFE_INTEGER..=SAFE_INTEGER;
            safe.contains(&epoch.valid_from) && safe.contains(&epoch.valid_until)
        });
        if config.schema != "wdbx-typed-host-config-v1" || grant.role != "service" || !bounds_valid
        {
            return Err(CommerceError::Operator(INVALID));
        }
        if epochs().any(|epoch| epoch.grants[0] != *grant) {
            return Err(CommerceError::Operator(
                "Commerce requires one stable WDBX host writer.",
            ));
        }
        Ok(config)
    }

    /// Runs `wdbx typed <command> <ledger> <config> <key> [files]`. The child
    /// has the server's environment, as the Node server's has. A child that
    /// takes too long is killed, so a commit that timed out may have happened.
    async fn run(
        &self,
        command: &str,
        ledger: &Path,
        files: &[&Path],
        max: usize,
    ) -> Result<Vec<u8>, CommandFailure> {
        let (mut stdout, mut stderr) = (Vec::new(), Vec::new());
        let child = Command::new(&self.options.binary)
            .args(["typed", command])
            .args([ledger, &self.options.config, &self.options.host_key])
            .args(files)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn();
        let kind = match child {
            Err(_) => "not started",
            Ok(mut child) => {
                let (out, err) = (child.stdout.take(), child.stderr.take());
                let work = async {
                    tokio::try_join!(
                        read_capped(out, &mut stdout, max),
                        read_capped(err, &mut stderr, max)
                    )?;
                    child.wait().await.map_err(|_| "lost")
                };
                match tokio::time::timeout(self.timeout, work).await {
                    Ok(Ok(status)) if status.success() => return Ok(stdout),
                    Ok(Ok(_)) => "refused",
                    Ok(Err(kind)) => kind,
                    Err(_) => "timed out",
                }
            }
        };
        Err(CommandFailure { kind, stderr })
    }

    async fn inspect(&self, ledger: &Path) -> Result<Inspection, Attempt> {
        let failure = match self.run("inspect", ledger, &[], INSPECTION_MAX).await {
            Ok(stdout) => match serde_json::from_slice::<Inspection>(&stdout) {
                Ok(inspection) if inspection.schema == "wdbx-typed-inspection-v1" => {
                    return Ok(inspection);
                }
                _ => "unexpected output",
            },
            Err(failure) if failure.is_contention() => return Err(Attempt::Retry),
            Err(failure) => failure.kind,
        };
        tracing::error!(failure, "wdbx typed inspect failed");
        Err(CommerceError::LedgerUnavailable.into())
    }

    /// Every invoice id, in order.
    pub(super) fn ids(&self) -> Result<Vec<String>, CommerceError> {
        self.host_config()?;
        let unreadable = io_failure("The commerce directory is unreadable.");
        let mut ids = Vec::new();
        for entry in fs::read_dir(&self.options.directory).map_err(&unreadable)? {
            let entry = entry.map_err(&unreadable)?;
            let Ok(name) = entry.file_name().into_string() else {
                continue;
            };
            if !is_ledger(&name) {
                continue;
            }
            if !entry.file_type().map_err(&unreadable)?.is_dir() {
                return Err(CommerceError::Operator("Invalid WDBX invoice directory."));
            }
            ids.push(name);
        }
        // Refused rather than cut short: an invoice must never go missing.
        if self.capacity.is_some_and(|capacity| ids.len() > capacity) {
            return Err(CommerceError::Operator(
                "Commerce invoice discovery capacity exceeded; operator review required.",
            ));
        }
        ids.sort();
        Ok(ids)
    }

    /// Reads the value of ledger `id` and lets `change` decide what becomes of
    /// it. `change` runs again whenever a write was not confirmed, so it must
    /// recognise its own work. Without `create`, a missing ledger stays missing.
    pub(super) async fn update<T>(
        &self,
        id: &str,
        create: bool,
        mut change: impl FnMut(Option<&str>) -> Result<Change<T>, CommerceError>,
    ) -> Result<T, CommerceError> {
        if !is_ledger(id) {
            return Err(CommerceError::InvoiceUnavailable);
        }
        let config = self.host_config()?;
        let ledger = self.options.directory.join(id);
        let missing = || {
            fs::symlink_metadata(&ledger)
                .is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        };
        if create {
            let lock = self.options.directory.join(".creation-lock");
            let _lock = DirLock::acquire(lock).await?;
            if missing() {
                if let Some(capacity) = self.capacity
                    && self.ids()?.len() >= capacity
                {
                    return Err(CommerceError::Capacity);
                }
                make_private(&ledger).map_err(io_failure("An invoice could not be made."))?;
            }
        } else if missing() {
            return change(None).map(|change| change.result);
        }
        require_private(&ledger)?;
        for attempt in 1..=ATTEMPTS {
            match self.attempt(&config, &ledger, &mut change).await {
                Ok(result) => return Ok(result),
                Err(Attempt::Stop(error)) => return Err(error),
                Err(Attempt::Retry) => sleep(PAUSE * attempt).await,
            }
        }
        Err(CommerceError::Unconfirmed)
    }

    async fn attempt<T>(
        &self,
        config: &HostConfig,
        ledger: &Path,
        change: &mut impl FnMut(Option<&str>) -> Result<Change<T>, CommerceError>,
    ) -> Result<T, Attempt> {
        let snapshot = self.inspect(ledger).await?;
        let grant = &config.current.grants[0];
        let writer = hex(&grant.writer);
        if snapshot.namespace != hex(&config.namespace)
            || snapshot
                .frontier
                .iter()
                .any(|head| head.writer_id != writer)
        {
            let what = "WDBX commerce namespace or writer mismatch.";
            return Err(CommerceError::Operator(what).into());
        }
        let current: Vec<&Row> = snapshot.rows.iter().filter(|row| row.current).collect();
        if current.len() > 1
            || current
                .iter()
                .any(|row| row.conflict_ids.len() != 1 || row.mutation.kv.key != KEY)
        {
            let what = "WDBX invoice conflict requires operator resolution.";
            return Err(CommerceError::Operator(what).into());
        }
        let previous = current.first().map(|row| row.mutation.kv.value.as_str());
        let Change { value, result } = change(previous)?;
        let Some(value) = value.filter(|value| Some(value.as_str()) != previous) else {
            return Ok(result);
        };
        if value.len() > VALUE_MAX {
            let what = "WDBX invoice payload capacity exceeded.";
            return Err(CommerceError::Operator(what).into());
        }

        let mut nonce = [0; 32];
        OsRng.fill_bytes(&mut nonce);
        let request = Request::create(&self.options.directory)?;
        let authorization = request.write(
            "auth.json",
            &serde_json::json!({
                "schema": "wdbx-typed-host-authorization-v1",
                "authorization": Authorization {
                    allowed: true,
                    writer_allowed: true,
                    principal: &grant.principal,
                    role: &grant.role,
                    namespace: &config.namespace,
                    policy: &config.current.policy,
                    consent: &config.current.consent,
                },
            }),
        )?;
        let observed = snapshot.frontier.iter().map(|head| Observed {
            // Checked above: every head is this writer's.
            writer: &grant.writer,
            sequence: head.sequence,
        });
        let transaction = request.write(
            "transaction.json",
            &serde_json::json!({
                "schema": "wdbx-typed-transaction-input-v1",
                "transaction": Transaction {
                    writer: &grant.writer,
                    sequence: snapshot.frontier.first().map_or(0, |head| head.sequence) + 1,
                    nonce,
                    observed: observed.collect(),
                    mutations: [Mutation {
                        kv: KeyValue { key: KEY.to_owned(), value },
                    }],
                },
            }),
        )?;
        let files = [authorization.as_path(), transaction.as_path()];
        match self.run("commit", ledger, &files, COMMIT_OUTPUT_MAX).await {
            Ok(_) => Ok(result),
            // It may have been written all the same.
            Err(failure) => {
                tracing::warn!(
                    failure = failure.kind,
                    "wdbx typed commit was not confirmed"
                );
                Err(Attempt::Retry)
            }
        }
    }

    /// One operation at a time for `user_id`, across processes: hold the
    /// answer for as long as the operation runs.
    pub(super) async fn lock_account(
        &self,
        user_id: &str,
    ) -> Result<impl Drop + Send + use<>, CommerceError> {
        self.host_config()?;
        let directory = self.options.directory.join(".account-locks");
        ensure_private(&directory)?;
        DirLock::acquire(directory.join(sha256_hex(user_id))).await
    }

    /// Whether the account was deleted. With `mark` it is from now on, for good:
    /// a create that was already running must not attribute an invoice to it.
    pub(super) async fn account_deleted(
        &self,
        user_id: &str,
        mark: bool,
    ) -> Result<bool, CommerceError> {
        let directory = self.options.directory.join(".account-ledgers");
        ensure_private(&directory)?;
        let accounts = Self {
            options: WdbxOptions {
                directory,
                ..self.options.clone()
            },
            timeout: self.timeout,
            capacity: None,
        };
        let id = derived_id(&["quesar-commerce-account-v1", user_id]);
        accounts
            .update(&id, mark, |value| match value {
                Some(value) if value != DELETED => Err(CommerceError::Operator(
                    "WDBX account deletion fence is invalid.",
                )),
                value => Ok(Change {
                    value: mark.then(|| DELETED.to_owned()),
                    result: mark || value.is_some(),
                }),
            })
            .await
    }
}
