//! Account deletion: purge a user's data and then the user, in one
//! transaction, with hooks for the cleanups that live outside the database.
//!
//! Ports `src/lib/server/account-deletion.server.ts` (`purgeUserData`) and the
//! `user.deleteUser.beforeDelete` wiring in `server.ts`. Order matters:
//!
//! 1. Commerce cleanup ([`CommerceUnlinker`]). A refusal aborts with nothing
//!    changed: the user is never deleted while commerce data still points at
//!    them.
//! 2. Workspace grants are revoked at the provider ([`WorkspaceRevoker`]),
//!    best effort. With the placeholder hook ([`NoWorkspaceRevoker`]) a user
//!    with any workspace connection is refused, with nothing changed.
//!    These are external calls, so they run before and outside the
//!    transaction and cannot be rolled back. A connection made or replaced
//!    while they ran is found by the transaction, which then starts over so no
//!    grant is deleted without an attempt to revoke it.
//! 3. One transaction. Its first statement locks the user row
//!    (`select … for update`), so a writer that links rows to the user without
//!    a foreign key (contact inquiries) and holds `for share` on that row
//!    either commits before the purge reads its tables or waits until the user
//!    is gone and then stores null. It then deletes the per-user rows, unlinks
//!    inquiries and, last, deletes the `"user"` row, whose cascades remove the credentials, linked
//!    accounts, sessions, passkeys and sign-in flows. Any failure rolls back
//!    all of it, the user row included.
//!
//! Inquiries are business records: kept, with `user_id` set to null.

use std::collections::HashMap;
use std::fmt;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use sqlx::PgPool;

use crate::error::AuthError;

/// What the hook traits return, so they can be used as `dyn` objects without
/// an extra dependency.
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// Why the commerce store refused to be cleaned up. Either way the account is
/// not deleted.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommerceUnlinkError {
    /// The store is fully configured but nothing here reaches it (only
    /// [`WdbxConfigGuard`] says so), so deletion must not proceed.
    Unavailable,
    /// The store refused or failed; the hook logged why.
    Failed,
    /// Some `WDBX_COMMERCE_*` setting is present but the configuration is not
    /// complete: cleanup cannot be trusted, so deletion fails closed.
    PartialConfiguration,
}

impl fmt::Display for CommerceUnlinkError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::Unavailable => "commerce account cleanup is not available",
            Self::Failed => "commerce account cleanup failed",
            Self::PartialConfiguration => {
                "commerce account cleanup requires complete configuration"
            }
        })
    }
}

impl std::error::Error for CommerceUnlinkError {}

/// Removes a user's associations from the commerce store
/// (`unlinkCommerceAccount`); implemented by `quesar_services::commerce`.
pub trait CommerceUnlinker: Send + Sync {
    /// The number of associations removed. An error aborts the deletion.
    fn unlink_account<'a>(
        &'a self,
        user_id: &'a str,
    ) -> BoxFuture<'a, Result<u64, CommerceUnlinkError>>;
}

/// Revokes a user's workspace grant at the provider
/// (`revokeAndDeleteWorkspaceConnection`, the revoke half); implemented by
/// `quesar_services::workspace`.
///
/// Deleting a connection's sealed refresh token without revoking the grant
/// would leave the grant live at Google or Microsoft with no way to revoke it
/// later. So a hook that cannot revoke says so through [`available`], and
/// deletion then refuses any user who has a connection.
///
/// [`available`]: WorkspaceRevoker::available
pub trait WorkspaceRevoker: Send + Sync {
    /// Whether this hook really revokes at the provider. A real revoker keeps
    /// the default; only the placeholder returns false.
    fn available(&self) -> bool {
        true
    }

    /// Whether the provider confirmed the revocation. Best effort: it never
    /// fails the deletion, and the stored connection is deleted either way.
    fn revoke<'a>(&'a self, user_id: &'a str, provider: &'a str) -> BoxFuture<'a, bool>;
}

/// The placeholder hook: nothing can be revoked at a provider, so deletion
/// refuses users who have a workspace connection (see [`WorkspaceRevoker`]).
#[derive(Debug, Default, Clone, Copy)]
pub struct NoWorkspaceRevoker;

impl WorkspaceRevoker for NoWorkspaceRevoker {
    fn available(&self) -> bool {
        false
    }

    fn revoke<'a>(&'a self, _user_id: &'a str, _provider: &'a str) -> BoxFuture<'a, bool> {
        Box::pin(async { false })
    }
}

const WDBX_BINARY: &str = "WDBX_BINARY";
const WDBX_COMMERCE_PREFIX: &str = "WDBX_COMMERCE_";
const WDBX_COMMERCE_REQUIRED: [&str; 3] = [
    "WDBX_COMMERCE_DIRECTORY",
    "WDBX_COMMERCE_CONFIG",
    "WDBX_COMMERCE_HOST_KEY",
];

/// The M2 commerce hook: the configuration check of `unlinkCommerceAccount`
/// and `wdbxOptions`, over an injected environment.
///
/// - All four of `WDBX_BINARY`, `WDBX_COMMERCE_DIRECTORY`,
///   `WDBX_COMMERCE_CONFIG` and `WDBX_COMMERCE_HOST_KEY` set to absolute paths:
///   the store would be used, and it cannot be reached before M6, so
///   [`CommerceUnlinkError::Unavailable`].
/// - Otherwise any `WDBX_COMMERCE_*` variable with a non-empty value:
///   [`CommerceUnlinkError::PartialConfiguration`].
/// - Otherwise nothing is configured and there is nothing to unlink.
///
/// Values are read exactly as the process has them: not trimmed, so a
/// whitespace-only value counts as set, as `process.env[k]` does in the
/// TypeScript. That can only make the guard refuse more, never less.
#[derive(Debug, Clone, Default)]
pub struct WdbxConfigGuard {
    variables: HashMap<String, String>,
}

impl WdbxConfigGuard {
    /// Keeps only the variables that matter here.
    pub fn new<K: Into<String>, V: Into<String>>(
        variables: impl IntoIterator<Item = (K, V)>,
    ) -> Self {
        Self {
            variables: variables
                .into_iter()
                .map(|(name, value)| (name.into(), value.into()))
                .filter(|(name, _)| name == WDBX_BINARY || name.starts_with(WDBX_COMMERCE_PREFIX))
                .collect(),
        }
    }

    fn absolute(&self, name: &str) -> bool {
        self.variables
            .get(name)
            .is_some_and(|value| !value.is_empty() && std::path::Path::new(value).is_absolute())
    }

    fn check(&self) -> Result<u64, CommerceUnlinkError> {
        if self.absolute(WDBX_BINARY) && WDBX_COMMERCE_REQUIRED.iter().all(|n| self.absolute(n)) {
            return Err(CommerceUnlinkError::Unavailable);
        }
        if self
            .variables
            .iter()
            .any(|(name, value)| name.starts_with(WDBX_COMMERCE_PREFIX) && !value.is_empty())
        {
            return Err(CommerceUnlinkError::PartialConfiguration);
        }
        Ok(0)
    }
}

impl CommerceUnlinker for WdbxConfigGuard {
    fn unlink_account<'a>(
        &'a self,
        _user_id: &'a str,
    ) -> BoxFuture<'a, Result<u64, CommerceUnlinkError>> {
        Box::pin(async { self.check() })
    }
}

/// The external cleanups a deletion calls.
#[derive(Clone)]
pub struct DeletionHooks {
    pub commerce: Arc<dyn CommerceUnlinker>,
    pub workspace: Arc<dyn WorkspaceRevoker>,
}

impl DeletionHooks {
    /// The M2 defaults: [`WdbxConfigGuard`] over `variables` and
    /// [`NoWorkspaceRevoker`].
    pub fn defaults<K: Into<String>, V: Into<String>>(
        variables: impl IntoIterator<Item = (K, V)>,
    ) -> Self {
        Self {
            commerce: Arc::new(WdbxConfigGuard::new(variables)),
            workspace: Arc::new(NoWorkspaceRevoker),
        }
    }
}

impl fmt::Debug for DeletionHooks {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("DeletionHooks").finish_non_exhaustive()
    }
}

#[derive(Debug)]
pub enum DeletionError {
    /// The commerce hook refused; nothing was changed.
    Commerce(CommerceUnlinkError),
    /// The user has workspace connections and no real revoker is wired, so
    /// deleting them would strand live provider grants; nothing was changed.
    WorkspaceRevocationUnavailable,
    /// Connections kept appearing while the deletion revoked them; nothing was
    /// changed.
    WorkspaceChanged,
    /// The database failed; if it failed inside the transaction, nothing in it
    /// was changed.
    Database(AuthError),
}

impl fmt::Display for DeletionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Commerce(error) => write!(f, "{error}"),
            Self::WorkspaceRevocationUnavailable => {
                f.write_str("workspace grants cannot be revoked yet")
            }
            Self::WorkspaceChanged => f.write_str("workspace connections kept changing"),
            Self::Database(error) => write!(f, "account deletion failed: {error}"),
        }
    }
}

impl std::error::Error for DeletionError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Commerce(error) => Some(error),
            Self::WorkspaceRevocationUnavailable | Self::WorkspaceChanged => None,
            Self::Database(error) => Some(error),
        }
    }
}

impl From<sqlx::Error> for DeletionError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error.into())
    }
}

/// What the revoker said about one workspace connection.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkspaceOutcome {
    pub provider: String,
    pub revoked: bool,
}

/// Rows deleted, per table.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DeletedCounts {
    pub workspace_connections: u64,
    pub audit_access_events: u64,
    pub conversation_audits: u64,
    pub chat_consents: u64,
    pub field_notes: u64,
    /// Their versions go with them, by cascade.
    pub studio_documents: u64,
    pub api_keys: u64,
    pub rate_limits: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PurgeReport {
    pub workspace: Vec<WorkspaceOutcome>,
    pub deleted: DeletedCounts,
    /// Inquiries kept, with their `user_id` cleared.
    pub inquiries_unlinked: u64,
}

/// How often a deletion starts over because a connection appeared meanwhile.
const REVOKE_ROUNDS: usize = 3;

/// Purges everything of `user_id`'s and then deletes the user. See the module
/// documentation for the order and what is atomic.
pub async fn purge_and_delete(
    pool: &PgPool,
    user_id: &str,
    hooks: &DeletionHooks,
) -> Result<PurgeReport, DeletionError> {
    // Unlinking cannot be undone, so what can refuse without a side effect
    // refuses first.
    if !hooks.workspace.available() && !connections(pool, user_id).await?.is_empty() {
        return Err(DeletionError::WorkspaceRevocationUnavailable);
    }
    hooks
        .commerce
        .unlink_account(user_id)
        .await
        .map_err(DeletionError::Commerce)?;

    let mut workspace = Vec::new();
    // Provider and envelope: a reconnect changes the envelope, so its grant
    // counts as one not attempted yet.
    let mut attempted: Vec<(String, String)> = Vec::new();
    for _ in 0..REVOKE_ROUNDS {
        let found = connections(pool, user_id).await?;
        if !found.is_empty() && !hooks.workspace.available() {
            return Err(DeletionError::WorkspaceRevocationUnavailable);
        }
        for connection in found {
            if attempted.contains(&connection) {
                continue;
            }
            let provider = connection.0.clone();
            let revoked = hooks.workspace.revoke(user_id, &provider).await;
            if !revoked {
                // Best effort, as in the TypeScript: the connection is deleted
                // anyway. The provider's name only, never a token.
                tracing::warn!(
                    provider,
                    "workspace grant revocation failed; deleting the connection anyway"
                );
            }
            workspace.push(WorkspaceOutcome { provider, revoked });
            attempted.push(connection);
        }
        if let Some((deleted, inquiries_unlinked)) = purge(pool, user_id, &attempted).await? {
            return Ok(PurgeReport {
                workspace,
                deleted,
                inquiries_unlinked,
            });
        }
    }
    Err(DeletionError::WorkspaceChanged)
}

/// The user's connections as (provider, envelope).
async fn connections(pool: &PgPool, user_id: &str) -> Result<Vec<(String, String)>, sqlx::Error> {
    sqlx::query_as(
        "select provider, sealed from workspace_connections where user_id = $1 order by provider",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

/// The transaction. `None`, with nothing changed, when it finds a connection
/// that is not in `attempted`.
async fn purge(
    pool: &PgPool,
    user_id: &str,
    attempted: &[(String, String)],
) -> Result<Option<(DeletedCounts, u64)>, DeletionError> {
    let mut tx = pool.begin().await?;
    // First, before any purge statement: see the module documentation. A
    // missing row (already deleted) changes nothing else.
    sqlx::query(r#"select id from "user" where id = $1 for update"#)
        .bind(user_id)
        .fetch_optional(&mut *tx)
        .await?;
    let connections: Vec<(String, String)> = sqlx::query_as(
        "delete from workspace_connections where user_id = $1 returning provider, sealed",
    )
    .bind(user_id)
    .fetch_all(&mut *tx)
    .await?;
    if connections.iter().any(|found| !attempted.contains(found)) {
        tx.rollback().await?;
        return Ok(None);
    }
    let workspace_connections = connections.len() as u64;
    // Before the audits themselves: the second condition reads them.
    let audit_access_events = sqlx::query(
        "delete from audit_access_events where actor_user_id = $1
           or audit_id in (select id from conversation_audits where user_id = $1)",
    )
    .bind(user_id)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    let conversation_audits = sqlx::query("delete from conversation_audits where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let chat_consents = sqlx::query("delete from chat_consents where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let field_notes = sqlx::query("delete from field_notes where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let studio_documents = sqlx::query("delete from studio_documents where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let api_keys = sqlx::query("delete from api_keys where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let rate_limits = sqlx::query("delete from rate_limits where subject = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    let inquiries_unlinked = sqlx::query("update inquiries set user_id = null where user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
    // Last: the cascades take the credentials, linked accounts, email
    // verifications, sessions, passkeys and flows with it.
    sqlx::query(r#"delete from "user" where id = $1"#)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    Ok(Some((
        DeletedCounts {
            workspace_connections,
            audit_access_events,
            conversation_audits,
            chat_consents,
            field_notes,
            studio_documents,
            api_keys,
            rate_limits,
        },
        inquiries_unlinked,
    )))
}
