//! A stand-in for the native `wdbx` binary, for tests only. It is written from
//! the TypeScript adapter and `notes/commerce/manual-invoicing.md`, so a test
//! that passes with it says nothing about the real binary.
//!
//! `typed inspect <ledger> <config> <key>` and
//! `typed commit <ledger> <config> <key> <auth> <transaction>`, one file per
//! commit in `<ledger>/journals`. Each run appends its command to
//! `<config>.calls`. A file `<config>.faults/<n>-<command>-<fault>` makes one
//! run of that command fail in that way.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use serde_json::{Value, json};

fn beside(config: &str, suffix: &str) -> PathBuf {
    PathBuf::from(format!("{config}.{suffix}"))
}

/// The first fault waiting for `command`, used up by this run.
fn fault(config: &str, command: &str) -> Option<String> {
    let mut names: Vec<String> = fs::read_dir(beside(config, "faults"))
        .ok()?
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .collect();
    names.sort();
    names.into_iter().find_map(|name| {
        let (_, rest) = name.split_once('-')?;
        let fault = rest.strip_prefix(command)?.strip_prefix('-')?.to_owned();
        // Only one run can remove it.
        fs::remove_file(beside(config, "faults").join(&name)).ok()?;
        Some(fault)
    })
}

fn read(path: &str) -> Value {
    serde_json::from_slice(&fs::read(path).expect("input file")).expect("input JSON")
}

fn hex(bytes: &Value) -> String {
    let bytes = bytes.as_array().expect("bytes");
    bytes
        .iter()
        .map(|b| format!("{:02x}", b.as_u64().expect("byte")))
        .collect()
}

fn versions(ledger: &str) -> Vec<Value> {
    let Ok(entries) = fs::read_dir(Path::new(ledger).join("journals")) else {
        return Vec::new();
    };
    let mut paths: Vec<PathBuf> = entries
        .map(|entry| entry.expect("journal").path())
        .collect();
    paths.retain(|path| path.extension().is_some_and(|e| e == "json"));
    paths.sort();
    paths
        .iter()
        .map(|path| read(path.to_str().expect("path")))
        .collect()
}

fn inspect(ledger: &str, config: &Value) -> Value {
    let versions = versions(ledger);
    let writer = hex(&config["current"]["grants"][0]["writer"]);
    let rows: Vec<Value> = versions
        .iter()
        .enumerate()
        .rev()
        .take(8)
        .map(|(at, kv)| {
            json!({
                "current": at + 1 == versions.len(),
                "conflict_ids": [format!("v{at}")],
                "mutation": { "kv": kv },
            })
        })
        .collect();
    let frontier = match versions.len() {
        0 => json!([]),
        sequence => json!([{ "writer_id": writer, "sequence": sequence }]),
    };
    json!({
        "schema": "wdbx-typed-inspection-v1",
        "namespace": hex(&config["namespace"]),
        "frontier": frontier,
        "rows": rows,
    })
}

fn commit(ledger: &str, config: &Value, auth: &Value, input: &Value) -> Result<(), &'static str> {
    let (grant, auth) = (&config["current"]["grants"][0], &auth["authorization"]);
    let admitted = auth["allowed"] == true
        && auth["writer_allowed"] == true
        && auth["principal"] == grant["principal"]
        && auth["role"] == grant["role"]
        && auth["namespace"] == config["namespace"]
        && auth["policy"] == config["current"]["policy"]
        && auth["consent"] == config["current"]["consent"];
    let transaction = &input["transaction"];
    if !admitted || transaction["writer"] != grant["writer"] {
        return Err("NotAdmitted");
    }
    if transaction["nonce"].as_array().map(Vec::len) != Some(32) {
        return Err("InvalidNonce");
    }
    let head = versions(ledger).len();
    let observed = match head {
        0 => json!([]),
        sequence => json!([{ "writer": grant["writer"], "sequence": sequence }]),
    };
    if transaction["sequence"] != head + 1 || transaction["observed"] != observed {
        return Err("StaleFrontier");
    }
    append(ledger, head + 1, &transaction["mutations"][0]["kv"])
}

/// Written aside, then linked into place, so a version is whole or absent and
/// only one writer gets each sequence.
fn append(ledger: &str, sequence: usize, kv: &Value) -> Result<(), &'static str> {
    let journals = Path::new(ledger).join("journals");
    fs::create_dir_all(&journals).expect("journals");
    let draft = journals.join(format!("{}.draft", std::process::id()));
    fs::write(&draft, kv.to_string()).expect("draft");
    let linked = fs::hard_link(&draft, journals.join(format!("{sequence:08}.json")));
    fs::remove_file(&draft).expect("draft");
    linked.map_err(|_| "StaleFrontier")
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let (command, ledger, config, key, files) = match *args {
        ["typed", command @ "inspect", ledger, config, key] => (command, ledger, config, key, None),
        [
            "typed",
            command @ "commit",
            ledger,
            config,
            key,
            auth,
            transaction,
        ] => (command, ledger, config, key, Some((auth, transaction))),
        _ => return ExitCode::from(2),
    };
    let calls = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(beside(config, "calls"));
    writeln!(calls.expect("calls"), "{command}").expect("calls");
    if fs::read(key).expect("host key").len() != 32 {
        return ExitCode::from(2);
    }
    let host = read(config);

    let fault = fault(config, command);
    let refuse = |word: &str| {
        eprintln!("{word}");
        ExitCode::FAILURE
    };
    match fault.as_deref() {
        Some("busy") => return refuse("WriterBusy"),
        Some("refused") => return refuse("SomethingElse"),
        Some("garbage") => {
            println!("not json");
            return ExitCode::SUCCESS;
        }
        Some("flood") => {
            let chunk = [b'x'; 1 << 16];
            let mut stdout = std::io::stdout();
            while stdout.write_all(&chunk).is_ok() {}
            return ExitCode::SUCCESS;
        }
        // Until the test says so.
        Some("held") => {
            fs::write(beside(config, "holding"), "").expect("holding");
            while !beside(config, "release").exists() {
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
        }
        // Another writer got there first.
        Some("overtaken") => {
            let head = versions(ledger).len();
            let other = json!({ "key": "invoice", "value": "from another writer" });
            append(ledger, head + 1, &other).expect("overtake");
        }
        _ => {}
    }
    match files {
        None => {
            let mut view = inspect(ledger, &host);
            match fault.as_deref() {
                Some("foreign") => {
                    view["frontier"] = json!([{ "writer_id": "ff".repeat(16), "sequence": 1 }]);
                }
                Some("conflict") => {
                    let row = json!({
                        "current": true, "conflict_ids": ["a"],
                        "mutation": { "kv": { "key": "invoice", "value": "x" } },
                    });
                    view["rows"] = json!([row, row]);
                }
                _ => {}
            }
            println!("{view}");
        }
        Some((auth, transaction)) => {
            if let Err(word) = commit(ledger, &host, &read(auth), &read(transaction)) {
                return refuse(word);
            }
            // Written, but nobody hears of it.
            if fault.as_deref() == Some("unacknowledged") {
                return ExitCode::FAILURE;
            }
        }
    }
    ExitCode::SUCCESS
}
