/** The signed-in user's own model usage, counted from their unexpired audits. */
import { getSql } from "@/lib/db";
import type { ChatSurface } from "@/lib/chat-surfaces";

export const USAGE_DAYS = 30;

export interface UsageGroup {
  provider: string;
  model: string;
  /** Null for requests outside a conversation, such as interface drafts and the lab. */
  surface: ChatSurface | null;
  exchanges: number;
  /** Exchanges whose token counts the provider reported; the token sums cover only these. */
  measured: number;
  inputTokens: number;
  outputTokens: number;
  /** Mean model time. Null when none was recorded. */
  averageMs: number | null;
}
export interface Usage {
  groups: UsageGroup[];
  /** UTC days with at least one exchange, newest first. */
  days: { day: string; exchanges: number }[];
}

export async function usageFor(userId: string): Promise<Usage> {
  const sql = await getSql();
  const [groups, days] = await Promise.all([
    sql<{
      provider: string;
      model: string;
      surface: ChatSurface | null;
      exchanges: number;
      measured: number;
      input_tokens: number;
      output_tokens: number;
      average_ms: number | null;
    }>`
      select provider, model, surface, count(*)::int as exchanges,
        count(*) filter (where input_tokens is not null and output_tokens is not null)::int as measured,
        coalesce(sum(input_tokens) filter (where output_tokens is not null), 0)::float8 as input_tokens,
        coalesce(sum(output_tokens) filter (where input_tokens is not null), 0)::float8 as output_tokens,
        avg(duration_ms)::float8 as average_ms
      from conversation_audits
      where user_id = ${userId} and expires_at > now()
        and created_at > now() - make_interval(days => ${USAGE_DAYS}::int)
      group by provider, model, surface
      order by exchanges desc, provider, model, surface`,
    sql<{ day: string; exchanges: number }>`
      select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::int as exchanges
      from conversation_audits
      where user_id = ${userId} and expires_at > now()
        and created_at > now() - make_interval(days => ${USAGE_DAYS}::int)
      group by 1 order by 1 desc`,
  ]);
  return {
    groups: groups.map((row) => ({
      provider: row.provider,
      model: row.model,
      surface: row.surface,
      exchanges: row.exchanges,
      measured: row.measured,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      averageMs: row.average_ms === null ? null : Math.round(row.average_ms),
    })),
    days,
  };
}
