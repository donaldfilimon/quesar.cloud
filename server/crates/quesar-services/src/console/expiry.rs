//! Deletes audits past their one-year retention and logs each deletion. The
//! server runs it daily; it replaces `/api/cron/audits-expire`.

use quesar_auth::AuthError;
use sqlx::PgPool;
use time::OffsetDateTime;

/// Beside the migration lock `(716_483, 1)` in `quesar-db`.
const LOCK_KEY: (i32, i32) = (716_483, 2);

/// How many audits were deleted, or `None` when another server is sweeping.
///
/// The owners are locked first, as every writer does, so a sweep and an
/// account deletion cannot deadlock. An audit whose owner is gone is deleted
/// without an event.
pub async fn expire(pool: &PgPool, now: OffsetDateTime) -> Result<Option<u64>, AuthError> {
    let mut tx = pool.begin().await?;
    let locked: bool = sqlx::query_scalar("select pg_try_advisory_xact_lock($1, $2)")
        .bind(LOCK_KEY.0)
        .bind(LOCK_KEY.1)
        .fetch_one(&mut *tx)
        .await?;
    if !locked {
        return Ok(None);
    }
    sqlx::query(
        r#"select id from "user" where id in
             (select user_id from conversation_audits where expires_at <= $1)
           order by id for share"#,
    )
    .bind(now)
    .execute(&mut *tx)
    .await?;
    let deleted: i64 = sqlx::query_scalar(
        r#"with gone as (
             delete from conversation_audits where expires_at <= $1 returning id, user_id
           ), logged as (
             insert into audit_access_events
               (audit_id, actor_user_id, actor_type, action, reason, outcome, occurred_at)
             select gone.id, gone.user_id, 'system', 'expire', 'one-year retention policy', 'succeeded', $1
             from gone join "user" u on u.id = gone.user_id
           )
           select count(*) from gone"#,
    )
    .bind(now)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Some(deleted.unsigned_abs()))
}
