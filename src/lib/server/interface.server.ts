/** Generated interfaces: a model proposes a document, and saved ones read the owner's data. */
import { runChat } from "@/lib/console.server";
import { getSql } from "@/lib/db";
import { listConversations } from "@/lib/server/conversations.server";
import { listDocuments, readDocument, type StudioFailure } from "@/lib/server/studio.server";
import {
  ACTIONS,
  FEED_SOURCES,
  METRIC_SOURCES,
  type FeedSource,
  type MetricSource,
} from "@/lib/studio/registry";
import { parseContent, sourcesOf, type InterfaceDocument } from "@/lib/studio/schemas";

const describe = (entries: Record<string, string>) =>
  Object.entries(entries)
    .map(([id, label]) => `"${id}" (${label})`)
    .join(", ");

const SYSTEM = `You design one page as a JSON document. Reply with the JSON object only, no prose and no code fence.
Shape: {"schemaVersion":1,"title":string,"root":Component[]}.
Components, with exactly these keys:
{"type":"stack","children":Component[]}
{"type":"grid","columns":2|3,"children":Component[]}
{"type":"heading","text":string}
{"type":"text","text":string}
{"type":"callout","tone":"info"|"warning","text":string}
{"type":"list","items":string[]}
{"type":"metric","source":one of ${describe(METRIC_SOURCES)}}
{"type":"feed","source":one of ${describe(FEED_SOURCES)},"limit":1-10}
{"type":"action","action":one of ${describe(
  Object.fromEntries(Object.entries(ACTIONS).map(([id, { label }]) => [id, label])),
)}}
At most 60 components, nested at most 4 deep. Never write statistics, results or claims about the user's data as text: use a metric or feed. If the request needs something that is not listed, leave it out and say so in one callout.`;

const MAX_DRAFT_CHARS = 12_000;

export type GeneratedInterface =
  | { ok: true; document: InterfaceDocument; provider: string; model: string }
  | { ok: false; reason: string; message: string };

/** Returns a validated draft and saves nothing; the owner previews it, then saves. */
export async function generateInterface(
  userId: string,
  request: string,
  current: unknown,
): Promise<GeneratedInterface> {
  let content = `Request: ${request}`;
  if (current !== undefined) {
    const parsed = parseContent("interface", current);
    if (!parsed.ok) return { ok: false, reason: "invalid", message: parsed.message };
    const json = JSON.stringify(parsed.content);
    if (json.length > MAX_DRAFT_CHARS)
      return {
        ok: false,
        reason: "too_large",
        message: "This interface is too large to change with a prompt. Edit it directly.",
      };
    content = `Current document:\n${json}\n\nChange it as follows: ${request}`;
  }
  const result = await runChat(userId, [{ role: "user", content }], {
    systemPrompt: SYSTEM,
    maxTokens: 2400,
  });
  if (!result.ok) return result;
  let value: unknown;
  try {
    value = JSON.parse(result.text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    value = undefined;
  }
  const draft = parseContent("interface", value);
  if (!draft.ok)
    return {
      ok: false,
      reason: "invalid_draft",
      message: "The model's draft was not a valid interface, so it was discarded. Try again.",
    };
  return { ok: true, document: draft.content, provider: result.provider, model: result.model };
}

export interface InterfaceData {
  metrics: Partial<Record<MetricSource, number>>;
  feeds: Partial<Record<FeedSource, { id: string; label: string; at: string }[]>>;
}

/** Data for a saved interface: only the sources that document names, only the owner's rows. */
export async function interfaceData(
  userId: string,
  id: string,
): Promise<{ ok: true; data: InterfaceData } | StudioFailure> {
  const saved = await readDocument(userId, "interface", id);
  if (!saved.ok) return saved;
  const { metrics, feeds } = sourcesOf(saved.document.content);
  const data: InterfaceData = { metrics: {}, feeds: {} };
  const sql = await getSql();
  if (metrics.length > 0) {
    const [row] = await sql<Record<MetricSource, number>>`
      select
        (select count(distinct conversation_id)::int from conversation_audits
          where user_id = ${userId} and expires_at > now()) as "conversations.count",
        (select count(*)::int from conversation_audits
          where user_id = ${userId} and expires_at > now()) as "exchanges.count",
        (select count(*)::int from studio_documents
          where user_id = ${userId} and kind = 'artifact') as "artifacts.count",
        (select count(*)::int from studio_documents
          where user_id = ${userId} and kind = 'agent') as "agents.count",
        (select count(*)::int from field_notes where user_id = ${userId}) as "notes.count"`;
    for (const source of metrics) data.metrics[source] = row[source];
  }
  for (const { source, limit } of feeds) {
    if (source === "notes.recent") {
      const notes = await sql<{ id: number; body: string; created_at: unknown }>`
        select id, body, created_at from field_notes
        where user_id = ${userId} order by created_at desc limit ${limit}`;
      data.feeds[source] = notes.map((note) => ({
        id: String(note.id),
        label: note.body.slice(0, 160),
        at: new Date(note.created_at as string).toISOString(),
      }));
    } else {
      const items =
        source === "artifacts.recent"
          ? await listDocuments(userId, "artifact")
          : await listConversations(userId);
      if (!items.ok) continue;
      const rows = "documents" in items ? items.documents : items.conversations;
      data.feeds[source] = rows.slice(0, limit).map((row) => ({
        id: row.id,
        label: row.title ?? "Cannot be decrypted",
        at: row.updatedAt,
      }));
    }
  }
  return { ok: true, data };
}
