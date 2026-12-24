//! Console chat, consent, sealed conversation audits, history, usage and the
//! admin reads (`src/lib/console.server.ts`, `conversations.server.ts` and
//! `usage.server.ts`).
//!
//! The rule every path keeps: a model reply is returned only after its sealed
//! audit row is stored. Missing encryption, consent or storage refuses; nothing
//! is ever stored as plaintext and no unlogged reply is returned.
//!
//! Every query is scoped by the session's user id. Each insert of a per-user
//! row reads the user row `for share` in the same statement, so it cannot land
//! after an account deletion has purged that user (see
//! `quesar_auth::user_lock`).

mod admin;
mod audits;
mod chat;
mod conversations;
pub mod expiry;
mod prompts;
mod usage;

use quesar_auth::{AuthError, Clock};
use quesar_contract::console::{
    AuditPolicy, ChatConsent, ConsentAccepted, ConsentReason, ConsoleStatus,
};
use quesar_contract::{Outcome, True};
use sqlx::PgPool;
use time::format_description::FormatItem;
use time::macros::format_description;
use time::{OffsetDateTime, UtcOffset};

use crate::catalog::Catalog;
use crate::crypto::SealingKeys;
use crate::llm::LlmClient;
use crate::rate_limit::RateLimiter;

pub use admin::summarize;
pub use audits::Thread;
pub use chat::{Exchange, ExchangeError, MAX_CHAT_BYTES, MAX_MESSAGE_CHARS, MAX_TURNS, sanitize};
pub use conversations::Filter;
pub use prompts::{AGENT_PROMPT, SYSTEM_PREAMBLE, desk_prompt, persona_prompt};

pub const POLICY_VERSION: &str = "2026-09-22.1";
pub const RETENTION_DAYS: u16 = 365;

pub(crate) const NO_KEY: &str =
    "Model requests are off because audit encryption (APP_ENCRYPTION_KEY) is not configured.";
pub(crate) const NO_CONSENT: &str =
    "Accept the current conversation audit policy before the first chat.";

/// Everything the console needs, borrowed for one request.
#[derive(Clone, Copy)]
pub struct Console<'a> {
    pub pool: &'a PgPool,
    pub sealing: &'a SealingKeys,
    pub llm: &'a dyn LlmClient,
    pub limiter: &'a RateLimiter,
    pub catalog: &'static Catalog,
    pub clock: &'a dyn Clock,
}

const ISO: &[FormatItem<'static>] =
    format_description!("[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:3]Z");

/// `Date.prototype.toISOString`.
pub(crate) fn iso(at: OffsetDateTime) -> String {
    at.to_offset(UtcOffset::UTC).format(ISO).unwrap_or_default()
}

/// The UUID shape the TypeScript accepts, compared as text and never parsed
/// and printed back: a different spelling must not match a stored id.
pub fn is_id(id: &str) -> bool {
    id.len() == 36
        && id.bytes().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => byte == b'-',
            14 => matches!(byte, b'1'..=b'8'),
            19 => matches!(byte, b'8' | b'9' | b'a' | b'b' | b'A' | b'B'),
            _ => byte.is_ascii_hexdigit(),
        })
}

impl Console<'_> {
    pub(crate) fn now(&self) -> OffsetDateTime {
        self.clock.now()
    }

    pub async fn status(&self, user_id: &str) -> Result<ConsoleStatus, AuthError> {
        Ok(ConsoleStatus {
            llm: self.llm.status(),
            encryption: self.sealing.configured(),
            consent: self.consent(user_id).await?,
            policy: AuditPolicy {
                version: POLICY_VERSION,
                retention_days: RETENTION_DAYS,
            },
        })
    }

    pub async fn consent(&self, user_id: &str) -> Result<ChatConsent, AuthError> {
        let row: Option<(OffsetDateTime, Option<OffsetDateTime>)> = sqlx::query_as(
            "select consented_at, withdrawn_at from chat_consents
             where user_id = $1 and policy_version = $2",
        )
        .bind(user_id)
        .bind(POLICY_VERSION)
        .fetch_optional(self.pool)
        .await?;
        Ok(ChatConsent {
            policy_version: POLICY_VERSION,
            accepted: matches!(row, Some((_, None))),
            consented_at: row.map(|(at, _)| iso(at)),
            withdrawn_at: row.and_then(|(_, at)| at).map(iso),
        })
    }

    pub async fn accept_consent(
        &self,
        user_id: &str,
        policy_version: &str,
    ) -> Result<Outcome<ConsentAccepted, ConsentReason>, AuthError> {
        if policy_version != POLICY_VERSION {
            return Ok(Outcome::refuse(
                ConsentReason::StalePolicy,
                "The audit policy changed. Reload and review the current version.",
            ));
        }
        sqlx::query(
            r#"insert into chat_consents (user_id, policy_version, consented_at, withdrawn_at, updated_at)
               select u.id, $2, $3, null, $3 from (select id from "user" where id = $1 for share) u
               on conflict (user_id, policy_version) do update set
                 consented_at = excluded.consented_at, withdrawn_at = null, updated_at = excluded.updated_at"#,
        )
        .bind(user_id)
        .bind(POLICY_VERSION)
        .bind(self.now())
        .execute(self.pool)
        .await?;
        Ok(Outcome::Done(ConsentAccepted {
            ok: True,
            consent: self.consent(user_id).await?,
        }))
    }

    pub async fn withdraw_consent(&self, user_id: &str) -> Result<ChatConsent, AuthError> {
        sqlx::query(
            "update chat_consents set withdrawn_at = $3, updated_at = $3
             where user_id = $1 and policy_version = $2",
        )
        .bind(user_id)
        .bind(POLICY_VERSION)
        .bind(self.now())
        .execute(self.pool)
        .await?;
        self.consent(user_id).await
    }
}

#[cfg(test)]
mod tests {
    use super::is_id;

    #[test]
    fn ids_are_uuids_as_text() {
        assert!(is_id("00000000-0000-4000-8000-000000000001"));
        assert!(is_id("ABCDEF00-0000-7000-B000-000000000001"));
        for bad in [
            "",
            "00000000-0000-0000-8000-000000000001",
            "00000000-0000-4000-7000-000000000001",
            "00000000000040008000000000000001",
            "00000000-0000-4000-8000-00000000000g",
            "00000000-0000-4000-8000-0000000000011",
        ] {
            assert!(!is_id(bad), "{bad}");
        }
    }
}
