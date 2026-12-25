//! The sealed audit store and its access log.

use quesar_auth::AuthError;
use quesar_contract::console::{
    AuditContent, AuditOpened, AuditReason, AuditReceipt, AuditRecord, AuditSummary,
    DeleteAuditResult, ReadAuditResult,
};
use quesar_contract::conversations::ChatSurface;
use quesar_contract::{Done, Outcome, True};
use time::{Duration, OffsetDateTime};

use super::{Console, POLICY_VERSION, RETENTION_DAYS, is_id, iso};
use crate::crypto::digest;
use crate::llm::Completion;

const LIST_LIMIT: i64 = 200;
const SUMMARY: &str = "id, user_id, provider, model, policy_version, created_at, expires_at";

/// The conversation an audit belongs to.
pub struct Thread {
    pub conversation_id: String,
    pub surface: ChatSurface,
    /// The desk, persona or agent id.
    pub variant: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Actor {
    User,
    Admin,
}

impl Actor {
    fn name(self) -> &'static str {
        match self {
            Self::User => "user",
            Self::Admin => "admin",
        }
    }
}

/// Who touched which audit, and why.
#[derive(Clone, Copy)]
pub(super) struct Access<'a> {
    pub audit_id: Option<&'a str>,
    pub actor_id: &'a str,
    pub actor: Actor,
    pub action: &'static str,
    pub reason: Option<&'a str>,
}

/// The reply must be withheld: its audit could not be stored.
#[derive(Debug)]
pub(super) struct NotRecorded;

#[derive(sqlx::FromRow)]
pub(super) struct SummaryRow {
    id: String,
    user_id: String,
    provider: String,
    model: String,
    policy_version: String,
    created_at: OffsetDateTime,
    expires_at: OffsetDateTime,
}

impl From<SummaryRow> for AuditSummary {
    fn from(row: SummaryRow) -> Self {
        Self {
            id: row.id,
            user_id: row.user_id,
            provider: row.provider,
            model: row.model,
            policy_version: row.policy_version,
            created_at: iso(row.created_at),
            expires_at: iso(row.expires_at),
        }
    }
}

#[derive(sqlx::FromRow)]
struct SealedRow {
    #[sqlx(flatten)]
    summary: SummaryRow,
    sealed: String,
    content_digest: String,
}

fn aad(id: &str, owner_id: &str) -> String {
    format!("audit:{id}:{owner_id}")
}

/// A provider count that fits the column; anything else is unknown.
fn whole(value: Option<i64>) -> Option<i32> {
    value
        .and_then(|value| i32::try_from(value).ok())
        .filter(|value| *value >= 0)
}

impl Console<'_> {
    pub(super) async fn log(&self, access: Access<'_>, outcome: &str) -> Result<(), AuthError> {
        sqlx::query(
            r#"insert into audit_access_events
                 (audit_id, actor_user_id, actor_type, action, reason, outcome, occurred_at)
               select $1, u.id, $3, $4, $5, $6, $7 from (select id from "user" where id = $2 for share) u"#,
        )
        .bind(access.audit_id)
        .bind(access.actor_id)
        .bind(access.actor.name())
        .bind(access.action)
        .bind(access.reason)
        .bind(outcome)
        .bind(self.now())
        .execute(self.pool)
        .await?;
        Ok(())
    }

    /// Logs a failure without hiding the error that caused it.
    pub(super) async fn log_failure(&self, access: Access<'_>) {
        if self.log(access, "failed").await.is_err() {
            tracing::error!(
                action = access.action,
                "an audit access failure could not be logged"
            );
        }
    }

    pub(super) fn open_audit(
        &self,
        sealed: &str,
        id: &str,
        owner_id: &str,
    ) -> Option<AuditContent> {
        let plaintext = self.sealing.open(sealed, &aad(id, owner_id)).ok()?;
        serde_json::from_str(&plaintext).ok()
    }

    /// Seals and stores one exchange. Nothing is stored if the user is gone.
    pub(super) async fn record(
        &self,
        user_id: &str,
        content: &AuditContent,
        completion: &Completion,
        duration_ms: i64,
        thread: Option<&Thread>,
    ) -> Result<AuditReceipt, NotRecorded> {
        let failed = |what: &'static str| {
            tracing::error!(what, "a conversation audit could not be stored");
            NotRecorded
        };
        let id = uuid::Uuid::new_v4().to_string();
        // One serialization for both the seal and the digest.
        let plaintext = serde_json::to_string(content).map_err(|_| failed("serialize"))?;
        let sealed = self
            .sealing
            .seal(&plaintext, &aad(&id, user_id))
            .map_err(|_| failed("seal"))?;
        let now = self.now();
        let expires = now + Duration::days(i64::from(RETENTION_DAYS));
        let stored = sqlx::query(
            r#"insert into conversation_audits
                 (id, user_id, provider, model, policy_version, sealed, content_digest,
                  conversation_id, surface, variant, input_tokens, output_tokens, duration_ms,
                  created_at, expires_at, project_id)
               select $1, u.id, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
                 (select project_id from conversation_audits
                  where user_id = $2 and conversation_id = $8 order by seq desc limit 1)
               from (select id from "user" where id = $2 for share) u"#,
        )
        .bind(&id)
        .bind(user_id)
        .bind(completion.provider)
        .bind(completion.model)
        .bind(POLICY_VERSION)
        .bind(sealed)
        .bind(digest(&plaintext))
        .bind(thread.map(|t| &t.conversation_id))
        .bind(thread.map(|t| t.surface.name()))
        .bind(thread.and_then(|t| t.variant.as_ref()))
        .bind(whole(completion.input_tokens))
        .bind(whole(completion.output_tokens))
        .bind(whole(Some(duration_ms)))
        .bind(now)
        .bind(expires)
        .execute(self.pool)
        .await
        .map_err(|_| failed("insert"))?;
        if stored.rows_affected() != 1 {
            return Err(failed("no user"));
        }
        Ok(AuditReceipt {
            id,
            created_at: iso(now),
            expires_at: iso(expires),
        })
    }

    pub async fn list_audits(&self, user_id: &str) -> Result<Vec<AuditSummary>, AuthError> {
        let access = Access {
            audit_id: None,
            actor_id: user_id,
            actor: Actor::User,
            action: "list",
            reason: None,
        };
        self.list(access, Some(user_id)).await
    }

    /// Summaries only, newest first; `owner` narrows to one user.
    pub(super) async fn list(
        &self,
        access: Access<'_>,
        owner: Option<&str>,
    ) -> Result<Vec<AuditSummary>, AuthError> {
        self.log(access, "requested").await?;
        let rows = sqlx::query_as::<_, SummaryRow>(sqlx::AssertSqlSafe(format!(
            "select {SUMMARY} from conversation_audits
             where expires_at > $1 and ($2::text is null or user_id = $2)
             order by created_at desc, seq desc limit {LIST_LIMIT}"
        )))
        .bind(self.now())
        .bind(owner)
        .fetch_all(self.pool)
        .await;
        match rows {
            Ok(rows) => {
                self.log(access, "succeeded").await?;
                Ok(rows.into_iter().map(Into::into).collect())
            }
            Err(error) => {
                self.log_failure(access).await;
                Err(error.into())
            }
        }
    }

    pub async fn read_audit(
        &self,
        user_id: &str,
        id: &str,
        download: bool,
    ) -> Result<ReadAuditResult, AuthError> {
        self.read(Access {
            audit_id: Some(id),
            actor_id: user_id,
            actor: Actor::User,
            action: if download { "export" } else { "read" },
            reason: None,
        })
        .await
    }

    pub(super) async fn read(&self, access: Access<'_>) -> Result<ReadAuditResult, AuthError> {
        let Some(id) = access.audit_id.filter(|id| is_id(id)) else {
            return Ok(Outcome::refuse(
                AuditReason::Invalid,
                "That audit record could not be opened.",
            ));
        };
        self.log(access, "requested").await?;
        let owner = (access.actor == Actor::User).then_some(access.actor_id);
        let row = sqlx::query_as::<_, SealedRow>(sqlx::AssertSqlSafe(format!(
            "select {SUMMARY}, sealed, content_digest from conversation_audits
             where id = $1 and expires_at > $2 and ($3::text is null or user_id = $3)"
        )))
        .bind(id)
        .bind(self.now())
        .bind(owner)
        .fetch_optional(self.pool)
        .await?;
        let refusal = match row {
            None => (AuditReason::NotFound, "That audit record no longer exists."),
            Some(_) if !self.sealing.configured() => (
                AuditReason::EncryptionNotConfigured,
                "Audit encryption is not configured, so this record cannot be opened.",
            ),
            // The associated data names the owner, so an admin read opens with
            // the row's user id.
            Some(row) => match self.open_audit(&row.sealed, id, &row.summary.user_id) {
                Some(content) => {
                    self.log(access, "succeeded").await?;
                    return Ok(Outcome::Done(AuditOpened {
                        ok: True,
                        audit: AuditRecord {
                            summary: row.summary.into(),
                            content_digest: row.content_digest,
                            content,
                        },
                    }));
                }
                None => {
                    tracing::error!("an audit could not be decrypted");
                    (
                        AuditReason::Undecryptable,
                        "That audit record could not be decrypted.",
                    )
                }
            },
        };
        self.log(access, "failed").await?;
        Ok(Outcome::refuse(refusal.0, refusal.1))
    }

    pub async fn delete_audit(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<DeleteAuditResult, AuthError> {
        self.delete(Access {
            audit_id: Some(id),
            actor_id: user_id,
            actor: Actor::User,
            action: "delete",
            reason: None,
        })
        .await
    }

    /// Deletes and logs in one statement.
    pub(super) async fn delete(&self, access: Access<'_>) -> Result<DeleteAuditResult, AuthError> {
        let Some(id) = access.audit_id.filter(|id| is_id(id)) else {
            return Ok(Outcome::refuse(
                AuditReason::Invalid,
                "That audit record could not be opened.",
            ));
        };
        self.log(access, "requested").await?;
        let owner = (access.actor == Actor::User).then_some(access.actor_id);
        let deleted = sqlx::query(
            r#"with actor as (select id from "user" where id = $4 for share),
             gone as (
               delete from conversation_audits
               where id = $1 and expires_at > $2 and ($3::text is null or user_id = $3)
                 and exists (select 1 from actor)
               returning id
             )
             insert into audit_access_events
               (audit_id, actor_user_id, actor_type, action, reason, outcome, occurred_at)
             select gone.id, $4, $5, 'delete', $6, 'succeeded', $2 from gone"#,
        )
        .bind(id)
        .bind(self.now())
        .bind(owner)
        .bind(access.actor_id)
        .bind(access.actor.name())
        .bind(access.reason)
        .execute(self.pool)
        .await;
        match deleted {
            Ok(done) if done.rows_affected() > 0 => Ok(Outcome::Done(Done { ok: True })),
            Ok(_) => {
                self.log(access, "failed").await?;
                Ok(Outcome::refuse(
                    AuditReason::NotFound,
                    "That audit record no longer exists.",
                ))
            }
            Err(error) => {
                self.log_failure(access).await;
                Err(error.into())
            }
        }
    }
}
