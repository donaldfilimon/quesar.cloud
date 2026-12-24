//! The signed-in user's own model usage, counted from their unexpired audits.

use quesar_auth::AuthError;
use quesar_contract::console::{Usage, UsageDay, UsageGroup};
use time::Duration;

use super::Console;

const USAGE_DAYS: i64 = 30;

#[derive(sqlx::FromRow)]
struct GroupRow {
    provider: String,
    model: String,
    surface: Option<String>,
    exchanges: i32,
    measured: i32,
    input_tokens: f64,
    output_tokens: f64,
    average_ms: Option<f64>,
}

impl Console<'_> {
    pub async fn usage(&self, user_id: &str) -> Result<Usage, AuthError> {
        let now = self.now();
        let since = now - Duration::days(USAGE_DAYS);
        // A row counts towards the token sums only when both figures are known.
        let groups = sqlx::query_as::<_, GroupRow>(
            "select provider, model, surface, count(*)::int as exchanges,
               count(*) filter (where input_tokens is not null and output_tokens is not null)::int as measured,
               coalesce(sum(input_tokens) filter (where output_tokens is not null), 0)::float8 as input_tokens,
               coalesce(sum(output_tokens) filter (where input_tokens is not null), 0)::float8 as output_tokens,
               avg(duration_ms)::float8 as average_ms
             from conversation_audits
             where user_id = $1 and expires_at > $2 and created_at > $3
             group by provider, model, surface
             order by exchanges desc, provider, model, surface",
        )
        .bind(user_id)
        .bind(now)
        .bind(since)
        .fetch_all(self.pool)
        .await?;
        let days: Vec<(String, i32)> = sqlx::query_as(
            "select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD'), count(*)::int
             from conversation_audits
             where user_id = $1 and expires_at > $2 and created_at > $3
             group by 1 order by 1 desc",
        )
        .bind(user_id)
        .bind(now)
        .bind(since)
        .fetch_all(self.pool)
        .await?;
        Ok(Usage {
            groups: groups
                .into_iter()
                .map(|row| UsageGroup {
                    provider: row.provider,
                    model: row.model,
                    surface: row.surface,
                    exchanges: row.exchanges,
                    measured: row.measured,
                    input_tokens: row.input_tokens,
                    output_tokens: row.output_tokens,
                    average_ms: row.average_ms.map(f64::round),
                })
                .collect(),
            days: days
                .into_iter()
                .map(|(day, exchanges)| UsageDay { day, exchanges })
                .collect(),
        })
    }
}
