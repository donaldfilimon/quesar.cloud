//! The admin reads. The caller has already checked the admin decision, on this
//! request; every access here carries the admin's written reason.

use quesar_auth::AuthError;
use quesar_contract::console::{
    AdminInquiries, AdminReason, AuditReason, AuditSummary, Conversion, DeleteAuditResult,
    EventCounts, InquiryRow, ReadAuditResult, TelemetrySummary,
};
use quesar_contract::{Outcome, True};
use time::OffsetDateTime;

use super::audits::{Access, Actor};
use super::{Console, iso};
use crate::text::{js_trim, utf16_len};

const REASON_MIN: usize = 8;
const REASON_MAX: usize = 200;
const BAD_REASON: &str = "An access reason of 8–200 characters is required.";
const PAGE_SIZE: usize = 25;

fn valid_reason(reason: &str) -> Option<&str> {
    let reason = js_trim(reason);
    (REASON_MIN..=REASON_MAX)
        .contains(&utf16_len(reason))
        .then_some(reason)
}

fn access<'a>(
    admin_id: &'a str,
    audit_id: Option<&'a str>,
    action: &'static str,
    reason: &'a str,
) -> Access<'a> {
    Access {
        audit_id,
        actor_id: admin_id,
        actor: Actor::Admin,
        action,
        reason: Some(reason),
    }
}

/// Counts per event, and the inquiry open-to-success rate to four places,
/// rounded half up as `toFixed(4)` does.
pub fn summarize(rows: Vec<(String, i64)>) -> TelemetrySummary {
    let count = |name: &str| rows.iter().find(|(e, _)| e == name).map_or(0, |(_, n)| *n);
    let (opens, successes) = (count("inquiry_open"), count("inquiry_success"));
    let rate = (opens > 0).then(|| {
        let scaled =
            (2 * i128::from(successes) * 10_000 + i128::from(opens)) / (2 * i128::from(opens));
        scaled as f64 / 10_000.0
    });
    TelemetrySummary {
        events: EventCounts(rows),
        conversion: Conversion {
            opens,
            successes,
            rate,
        },
    }
}

#[derive(sqlx::FromRow)]
struct Row {
    id: i64,
    user_id: Option<String>,
    name: String,
    email: String,
    company: String,
    project_type: String,
    message: String,
    created_at: OffsetDateTime,
}

impl Console<'_> {
    pub async fn admin_list_audits(
        &self,
        admin_id: &str,
        reason: &str,
        user_id: Option<&str>,
    ) -> Result<Outcome<Vec<AuditSummary>, AdminReason>, AuthError> {
        let Some(reason) = valid_reason(reason) else {
            return Ok(Outcome::refuse(AdminReason::Invalid, BAD_REASON));
        };
        let owner = user_id.map(js_trim).filter(|id| !id.is_empty());
        self.list(access(admin_id, None, "list", reason), owner)
            .await
            .map(Outcome::Done)
    }

    pub async fn admin_read_audit(
        &self,
        admin_id: &str,
        id: &str,
        reason: &str,
    ) -> Result<ReadAuditResult, AuthError> {
        match valid_reason(reason) {
            Some(reason) => self.read(access(admin_id, Some(id), "read", reason)).await,
            None => Ok(Outcome::refuse(AuditReason::Invalid, BAD_REASON)),
        }
    }

    pub async fn admin_delete_audit(
        &self,
        admin_id: &str,
        id: &str,
        reason: &str,
    ) -> Result<DeleteAuditResult, AuthError> {
        match valid_reason(reason) {
            Some(reason) => {
                self.delete(access(admin_id, Some(id), "delete", reason))
                    .await
            }
            None => Ok(Outcome::refuse(AuditReason::Invalid, BAD_REASON)),
        }
    }

    pub async fn admin_telemetry(&self) -> Result<TelemetrySummary, AuthError> {
        let rows: Vec<(String, i64)> = sqlx::query_as(
            "select event, count(*) from telemetry_events group by event order by count(*) desc, event",
        )
        .fetch_all(self.pool)
        .await?;
        Ok(summarize(rows))
    }

    pub async fn admin_inquiries(&self, page: u32) -> Result<AdminInquiries, AuthError> {
        let page = page.max(1);
        let mut rows = sqlx::query_as::<_, Row>(
            "select id::int8 as id, user_id, name, email, company, project_type, message, created_at
             from inquiries order by created_at desc, id desc limit $1 offset $2",
        )
        .bind(PAGE_SIZE as i64 + 1)
        .bind(i64::from(page - 1) * PAGE_SIZE as i64)
        .fetch_all(self.pool)
        .await?;
        let has_more = rows.len() > PAGE_SIZE;
        rows.truncate(PAGE_SIZE);
        Ok(AdminInquiries {
            ok: True,
            page,
            has_more,
            inquiries: rows
                .into_iter()
                .map(|row| InquiryRow {
                    id: row.id,
                    user_id: row.user_id,
                    name: row.name,
                    email: row.email,
                    company: row.company,
                    project_type: row.project_type,
                    message: row.message,
                    created_at: iso(row.created_at),
                })
                .collect(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_rate_rounds_half_up_like_to_fixed() {
        let rate = |s, o| {
            summarize(vec![
                ("inquiry_open".into(), o),
                ("inquiry_success".into(), s),
            ])
            .conversion
            .rate
        };
        assert_eq!(rate(1, 3), Some(0.3333));
        assert_eq!(rate(2, 3), Some(0.6667));
        // 0.03125 is a tie in binary too.
        assert_eq!(rate(1, 32), Some(0.0313));
        assert_eq!(rate(0, 0), None);
    }

    #[test]
    fn reasons_are_measured_after_trimming() {
        assert_eq!(valid_reason("  12345678 "), Some("12345678"));
        assert_eq!(valid_reason("  1234567 "), None);
        assert_eq!(valid_reason(&"x".repeat(201)), None);
    }
}
