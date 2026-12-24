//! Read-only API keys. A key reads its owner's artifacts and nothing else, and
//! is stored only as the SHA-256 of 256 random bits.

use aes_gcm::aead::OsRng;
use aes_gcm::aead::rand_core::RngCore;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use quesar_auth::AuthError;
use quesar_contract::studio::{ApiKeyCreated, ApiKeySummary, KeyReason, Revoked};
use quesar_contract::{Outcome, True};
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};

use crate::console::{Console, iso};

pub const MAX_KEYS: i64 = 10;
/// The lifetimes on offer, in days.
pub const KEY_DAYS: [u16; 3] = [30, 90, 365];
const PREFIX: &str = "qsr_";

fn hash(key: &str) -> String {
    Sha256::digest(key)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// `qsr_` and 43 base64url characters.
fn well_formed(key: &str) -> bool {
    key.strip_prefix(PREFIX).is_some_and(|rest| {
        rest.len() == 43
            && rest
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    })
}

type KeyRow = (
    String,
    String,
    String,
    OffsetDateTime,
    OffsetDateTime,
    Option<OffsetDateTime>,
);

impl Console<'_> {
    pub async fn list_keys(&self, user_id: &str) -> Result<Vec<ApiKeySummary>, AuthError> {
        let rows: Vec<KeyRow> = sqlx::query_as(
            "select id, name, hint, created_at, expires_at, last_used_at from api_keys
             where user_id = $1 order by created_at desc, id",
        )
        .bind(user_id)
        .fetch_all(self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(
                |(id, name, hint, created_at, expires_at, last_used_at)| ApiKeySummary {
                    id,
                    name,
                    hint,
                    created_at: iso(created_at),
                    expires_at: iso(expires_at),
                    last_used_at: last_used_at.map(iso),
                },
            )
            .collect())
    }

    /// The returned key is the only copy.
    pub async fn create_key(
        &self,
        user_id: &str,
        name: &str,
        days: u16,
    ) -> Result<Outcome<ApiKeyCreated, KeyReason>, AuthError> {
        let mut bytes = [0u8; 32];
        OsRng.fill_bytes(&mut bytes);
        let key = format!("{PREFIX}{}", URL_SAFE_NO_PAD.encode(bytes));
        let now = self.now();
        let stored = sqlx::query(
            r#"insert into api_keys (id, user_id, name, key_hash, hint, created_at, expires_at)
               select $1, u.id, $3, $4, $5, $6, $7
               from (select id from "user" where id = $2 for share) u
               where (select count(*) from api_keys where user_id = $2) < $8"#,
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(user_id)
        .bind(name)
        .bind(hash(&key))
        .bind(&key[key.len() - 4..])
        .bind(now)
        .bind(now + Duration::days(days.into()))
        .bind(MAX_KEYS)
        .execute(self.pool)
        .await?;
        Ok(if stored.rows_affected() > 0 {
            Outcome::Done(ApiKeyCreated { ok: True, key })
        } else {
            Outcome::refuse(
                KeyReason::Limit,
                format!("You have {MAX_KEYS} keys. Revoke one to add another."),
            )
        })
    }

    /// Deletes the row, so the next request with the key is refused.
    pub async fn revoke_key(&self, user_id: &str, id: &str) -> Result<Revoked, AuthError> {
        let gone = sqlx::query("delete from api_keys where id = $1 and user_id = $2")
            .bind(id)
            .bind(user_id)
            .execute(self.pool)
            .await?;
        Ok(Revoked {
            ok: gone.rows_affected() > 0,
        })
    }

    /// The owner of an unexpired key, noting its use.
    pub async fn key_owner(&self, key: &str) -> Result<Option<String>, AuthError> {
        if !well_formed(key) {
            return Ok(None);
        }
        Ok(sqlx::query_scalar(
            "update api_keys set last_used_at = $2
             where key_hash = $1 and expires_at > $2 returning user_id",
        )
        .bind(hash(key))
        .bind(self.now())
        .fetch_optional(self.pool)
        .await?)
    }
}
