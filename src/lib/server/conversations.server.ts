/**
 * Conversation history, rebuilt from the user's own sealed audits.
 *
 * Each streamed exchange already seals one audit (`{ messages, reply }`). Audits that
 * share a `conversation_id` are one conversation, and each contributes its last user
 * message and its reply. Nothing is stored twice, so expiry, "delete my audits" and
 * account deletion cover history with no extra rule. Every query is scoped by the
 * session's user id; another user's conversation is indistinguishable from none.
 */
import { getSql } from "@/lib/db";
import { accessEvent, auditAad, isAuditId, type AuditContent } from "@/lib/console.server";
import type { ChatSurface } from "@/lib/chat-surfaces";
import { encryptionConfigured, open } from "@/lib/server/crypto.server";

const LIST_LIMIT = 50;
const TITLE_CHARS = 80;

export interface ConversationSummary {
  id: string;
  surface: ChatSurface;
  /** The desk or persona id; null for the console. */
  variant: string | null;
  /** From the first question. Null when it cannot be decrypted with the current keys. */
  title: string | null;
  exchanges: number;
  updatedAt: string;
  projectId: string | null;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export interface ConversationRecord {
  id: string;
  surface: ChatSurface;
  variant: string | null;
  messages: ConversationMessage[];
}

type Failure = {
  ok: false;
  reason: "invalid" | "not_found" | "encryption_not_configured" | "undecryptable";
  message: string;
};
const NOT_FOUND: Failure = {
  ok: false,
  reason: "not_found",
  message: "That conversation no longer exists.",
};
const INVALID: Failure = {
  ok: false,
  reason: "invalid",
  message: "That conversation could not be opened.",
};
const NO_KEY: Failure = {
  ok: false,
  reason: "encryption_not_configured",
  message: "Audit encryption is not configured, so conversations cannot be opened.",
};

type SealedRow = { id: string; sealed: string };

function question(content: AuditContent): string {
  return content.messages.filter((message) => message.role === "user").at(-1)?.content ?? "";
}

function unseal(row: SealedRow, userId: string): AuditContent {
  return JSON.parse(open(row.sealed, auditAad(row.id, userId))) as AuditContent;
}

function titleOf(row: SealedRow, userId: string): string | null {
  try {
    const text = question(unseal(row, userId)).replace(/\s+/g, " ").trim();
    return text.length > TITLE_CHARS ? `${text.slice(0, TITLE_CHARS - 1).trimEnd()}…` : text;
  } catch {
    return null;
  }
}

export async function listConversations(
  userId: string,
  /** Omit for every surface. */
  surface?: ChatSurface,
  only: { ids?: string[]; projectId?: string } = {},
): Promise<{ ok: true; conversations: ConversationSummary[] } | Failure> {
  if (!encryptionConfigured()) return NO_KEY;
  const actor = { auditId: null, actorUserId: userId, actorType: "user", action: "list" } as const;
  await accessEvent({ ...actor, outcome: "requested" });
  const ids = only.ids ?? null;
  const project = only.projectId ?? null;
  const sql = await getSql();
  const rows = await sql<{
    conversation_id: string;
    project_id: string | null;
    surface: ChatSurface;
    variant: string | null;
    exchanges: number;
    updated_at: unknown;
    id: string;
    sealed: string;
  }>`
    with mine as (
      select id, conversation_id, surface, variant, sealed, created_at, seq, project_id from conversation_audits
      where user_id = ${userId}
        and (${surface ?? null}::text is null or surface = ${surface ?? null})
        and (${ids}::text[] is null or conversation_id = any(${ids}::text[]))
        and (${project}::text is null or project_id = ${project})
        and conversation_id is not null and expires_at > now()
    ), threads as (
      select conversation_id, count(*)::int as exchanges, max(created_at) as updated_at
      from mine group by conversation_id order by max(created_at) desc limit ${LIST_LIMIT}
    )
    select distinct on (threads.updated_at, threads.conversation_id)
      threads.conversation_id, threads.exchanges, threads.updated_at,
      mine.id, mine.surface, mine.variant, mine.sealed, mine.project_id
    from threads join mine on mine.conversation_id = threads.conversation_id
    order by threads.updated_at desc, threads.conversation_id, mine.seq`;
  await accessEvent({ ...actor, outcome: "succeeded" });
  return {
    ok: true,
    conversations: rows.map((row) => ({
      id: row.conversation_id,
      surface: row.surface,
      variant: row.variant,
      title: titleOf(row, userId),
      exchanges: row.exchanges,
      updatedAt: new Date(row.updated_at as string).toISOString(),
      projectId: row.project_id,
    })),
  };
}

const SEARCH_AUDITS = 1000;

/**
 * Conversations whose questions or replies contain `query`, newest first. The text is
 * sealed, so the database cannot search it: the newest audits are opened here instead.
 * `complete` is false when older audits were left out.
 */
export async function searchConversations(
  userId: string,
  surface: ChatSurface,
  query: string,
): Promise<{ ok: true; conversations: ConversationSummary[]; complete: boolean } | Failure> {
  if (!encryptionConfigured()) return NO_KEY;
  const needle = query.trim().toLowerCase();
  const actor = { auditId: null, actorUserId: userId, actorType: "user", action: "list" } as const;
  await accessEvent({ ...actor, outcome: "requested", reason: "history search" });
  const sql = await getSql();
  const rows = await sql<SealedRow & { conversation_id: string }>`
    select id, sealed, conversation_id from conversation_audits
    where user_id = ${userId} and surface = ${surface}
      and conversation_id is not null and expires_at > now()
    order by seq desc limit ${SEARCH_AUDITS + 1}`;
  const ids = new Set<string>();
  for (const row of rows.slice(0, SEARCH_AUDITS)) {
    if (ids.has(row.conversation_id)) continue;
    try {
      const content = unseal(row, userId);
      if (`${question(content)}\n${content.reply}`.toLowerCase().includes(needle))
        ids.add(row.conversation_id);
    } catch {
      // Sealed under a lost key: it cannot match.
    }
  }
  await accessEvent({ ...actor, outcome: "succeeded", reason: "history search" });
  const list = await listConversations(userId, surface, { ids: [...ids] });
  return list.ok ? { ...list, complete: rows.length <= SEARCH_AUDITS } : list;
}

export async function readConversation(
  userId: string,
  id: unknown,
): Promise<{ ok: true; conversation: ConversationRecord } | Failure> {
  if (!isAuditId(id)) return INVALID;
  if (!encryptionConfigured()) return NO_KEY;
  const sql = await getSql();
  // One statement logs the read of every audit it opens.
  const rows = await sql<SealedRow & { surface: ChatSurface; variant: string | null }>`
    with mine as (
      select id, sealed, surface, variant, seq from conversation_audits
      where user_id = ${userId} and conversation_id = ${id} and expires_at > now()
    ), logged as (
      insert into audit_access_events (audit_id, actor_user_id, actor_type, action, outcome)
      select id, ${userId}, 'user', 'read', 'requested' from mine
    )
    select id, sealed, surface, variant from mine order by seq`;
  if (rows.length === 0) return NOT_FOUND;
  const outcome = async (value: "succeeded" | "failed") => {
    await sql`
      insert into audit_access_events (audit_id, actor_user_id, actor_type, action, outcome)
      select id, ${userId}, 'user', 'read', ${value} from conversation_audits
      where user_id = ${userId} and conversation_id = ${id}`;
  };
  let messages: ConversationMessage[];
  try {
    messages = rows.flatMap((row) => {
      const content = unseal(row, userId);
      return [
        { id: `${row.id}-user`, role: "user" as const, text: question(content) },
        { id: `${row.id}-assistant`, role: "assistant" as const, text: content.reply },
      ];
    });
  } catch {
    console.error("A conversation could not be decrypted.");
    await outcome("failed");
    return {
      ok: false,
      reason: "undecryptable",
      message: "That conversation could not be decrypted.",
    };
  }
  await outcome("succeeded");
  const { surface, variant } = rows[0];
  return { ok: true, conversation: { id, surface, variant, messages } };
}

/** File a conversation under one of the owner's projects, or under none. */
export async function fileConversation(
  userId: string,
  id: unknown,
  projectId: string | null,
): Promise<{ ok: true } | Failure> {
  if (!isAuditId(id)) return INVALID;
  const sql = await getSql();
  const rows = await sql`
    update conversation_audits set project_id = ${projectId}
    where user_id = ${userId} and conversation_id = ${id} and expires_at > now()
      and (${projectId}::text is null or exists (
        select 1 from studio_documents
        where id = ${projectId} and user_id = ${userId} and kind = 'project'))
    returning id`;
  return rows.length > 0 ? { ok: true } : NOT_FOUND;
}

/** Delete a conversation, which is its audits, and log each deletion in the same statement. */
export async function deleteConversation(
  userId: string,
  id: unknown,
): Promise<{ ok: true; deleted: number } | Failure> {
  if (!isAuditId(id)) return INVALID;
  const sql = await getSql();
  const rows = await sql`
    with gone as (
      delete from conversation_audits
      where user_id = ${userId} and conversation_id = ${id}
      returning id
    )
    insert into audit_access_events (audit_id, actor_user_id, actor_type, action, outcome)
    select id, ${userId}, 'user', 'delete', 'succeeded' from gone
    returning audit_id`;
  return rows.length > 0 ? { ok: true, deleted: rows.length } : NOT_FOUND;
}
