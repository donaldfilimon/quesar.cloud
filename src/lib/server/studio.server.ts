/**
 * Sealed, versioned storage for studio documents, always scoped by the session's
 * user id. `Sql` has no transactions, so each change is one data-modifying statement;
 * `head` doubles as the optimistic lock, so a stale tab cannot overwrite a newer save.
 */
import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";
import { isAuditId as isId } from "@/lib/console.server";
import { encryptionConfigured, open, seal } from "@/lib/server/crypto.server";
import { parseContent, type DocumentContent, type DocumentKind } from "@/lib/studio/schemas";

export const MAX_DOCUMENTS = 200;
export const MAX_VERSIONS = 50;

export interface DocumentSummary {
  id: string;
  kind: DocumentKind;
  /** Null when it cannot be decrypted with the current keys. */
  title: string | null;
  projectId: string | null;
  updatedAt: string;
}

export interface StudioDocument<K extends DocumentKind = DocumentKind> {
  id: string;
  kind: K;
  projectId: string | null;
  head: number;
  canUndo: boolean;
  canRedo: boolean;
  updatedAt: string;
  content: DocumentContent[K];
}

type Reason =
  | "invalid"
  | "not_found"
  | "conflict"
  | "limit"
  | "encryption_not_configured"
  | "unreadable";
export type StudioFailure = { ok: false; reason: Reason; message: string };
export type StudioResult<K extends DocumentKind = DocumentKind> =
  { ok: true; document: StudioDocument<K> } | StudioFailure;

const fail = (reason: Reason, message: string): StudioFailure => ({ ok: false, reason, message });
const missing = () => fail("not_found", "That document no longer exists.");
const noKey = () =>
  fail(
    "encryption_not_configured",
    "Studio documents are off because encryption (APP_ENCRYPTION_KEY) is not configured.",
  );

const aad = (id: string, kind: DocumentKind, userId: string) => `studio:${kind}:${id}:${userId}`;
const iso = (value: unknown) => new Date(value as string).toISOString();

export async function listDocuments(
  userId: string,
  kind?: DocumentKind,
): Promise<{ ok: true; documents: DocumentSummary[] } | StudioFailure> {
  if (!encryptionConfigured()) return noKey();
  const sql = await getSql();
  const rows = await sql<{
    id: string;
    kind: DocumentKind;
    project_id: string | null;
    updated_at: unknown;
    sealed: string;
  }>`
    select d.id, d.kind, d.project_id, d.updated_at, v.sealed
    from studio_documents d
    join studio_versions v on v.document_id = d.id and v.version = d.head
    where d.user_id = ${userId} and (${kind ?? null}::text is null or d.kind = ${kind ?? null})
    order by d.updated_at desc, d.id limit ${MAX_DOCUMENTS}`;
  return {
    ok: true,
    documents: rows.map((row) => {
      let title: string | null = null;
      try {
        title = (JSON.parse(open(row.sealed, aad(row.id, row.kind, userId))) as { title: string })
          .title;
      } catch {
        // Listed without a title so the owner can still delete it.
      }
      return {
        id: row.id,
        kind: row.kind,
        title,
        projectId: row.project_id,
        updatedAt: iso(row.updated_at),
      };
    }),
  };
}

export async function readDocument<K extends DocumentKind>(
  userId: string,
  kind: K,
  id: unknown,
): Promise<StudioResult<K>> {
  if (!isId(id)) return missing();
  if (!encryptionConfigured()) return noKey();
  const sql = await getSql();
  const [row] = await sql<{
    project_id: string | null;
    head: number;
    updated_at: unknown;
    sealed: string;
    can_undo: boolean;
    can_redo: boolean;
  }>`
    select d.project_id, d.head, d.updated_at, v.sealed,
      exists (select 1 from studio_versions o where o.document_id = d.id and o.version < d.head) as can_undo,
      exists (select 1 from studio_versions o where o.document_id = d.id and o.version > d.head) as can_redo
    from studio_documents d
    join studio_versions v on v.document_id = d.id and v.version = d.head
    where d.id = ${id} and d.user_id = ${userId} and d.kind = ${kind}`;
  if (!row) return missing();
  let parsed: ReturnType<typeof parseContent<K>>;
  try {
    parsed = parseContent(kind, JSON.parse(open(row.sealed, aad(id, kind, userId))));
  } catch {
    console.error("A studio document could not be decrypted.");
    return fail("unreadable", "That document could not be decrypted.");
  }
  if (!parsed.ok) return fail("unreadable", "That document no longer matches its format.");
  return {
    ok: true,
    document: {
      id,
      kind,
      projectId: row.project_id,
      head: row.head,
      canUndo: row.can_undo,
      canRedo: row.can_redo,
      updatedAt: iso(row.updated_at),
      content: parsed.content,
    },
  };
}

async function ownsProject(userId: string, projectId: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql`
    select 1 from studio_documents
    where id = ${projectId} and user_id = ${userId} and kind = 'project'`;
  return rows.length > 0;
}

export interface SaveInput<K extends DocumentKind> {
  kind: K;
  /** Omit both to create. */
  id?: string;
  head?: number;
  projectId?: string | null;
  content: unknown;
}

export async function saveDocument<K extends DocumentKind>(
  userId: string,
  { kind, id, head, projectId = null, content }: SaveInput<K>,
): Promise<StudioResult<K>> {
  if (!encryptionConfigured()) return noKey();
  const parsed = parseContent(kind, content);
  if (!parsed.ok) return fail("invalid", parsed.message);
  if (projectId !== null && (kind === "project" || !(await ownsProject(userId, projectId))))
    return fail("invalid", "Choose one of your own projects.");
  const sql = await getSql();
  const plaintext = JSON.stringify(parsed.content);

  if (id === undefined) {
    const created = randomUUID();
    const rows = await sql`
      with doc as (
        insert into studio_documents (id, user_id, kind, project_id, head)
        select ${created}, ${userId}, ${kind}, ${projectId}, 1
        where (select count(*) from studio_documents where user_id = ${userId}) < ${MAX_DOCUMENTS}
        returning id
      )
      insert into studio_versions (document_id, version, sealed)
      select id, 1, ${seal(plaintext, aad(created, kind, userId))} from doc
      returning document_id`;
    if (rows.length === 0)
      return fail("limit", `You have ${MAX_DOCUMENTS} documents. Delete one to add another.`);
    return readDocument(userId, kind, created);
  }

  if (!isId(id) || head === undefined) return missing();
  // The new number is above every kept one, so it never collides with a dropped version.
  const rows = await sql`
    with doc as (
      update studio_documents set
        head = (select max(version) + 1 from studio_versions where document_id = ${id}),
        project_id = ${projectId}, updated_at = now()
      where id = ${id} and user_id = ${userId} and kind = ${kind} and head = ${head}
      returning id, head
    ), dropped as (
      delete from studio_versions v using doc
      where v.document_id = doc.id and (v.version > ${head} or v.version in (
        select version from studio_versions
        where document_id = ${id} and version <= ${head}
        order by version desc offset ${MAX_VERSIONS - 1}))
    )
    insert into studio_versions (document_id, version, sealed)
    select id, head, ${seal(plaintext, aad(id, kind, userId))} from doc
    returning document_id`;
  if (rows.length === 0) return staleOrMissing(userId, kind, id);
  return readDocument(userId, kind, id);
}

async function staleOrMissing(
  userId: string,
  kind: DocumentKind,
  id: string,
): Promise<StudioFailure> {
  const current = await readDocument(userId, kind, id);
  if (!current.ok && current.reason === "not_found") return current;
  return fail("conflict", "This document changed somewhere else. Reopen it, then try again.");
}

/** Undo or redo: move `head` to the neighbouring kept version. */
export async function stepDocument<K extends DocumentKind>(
  userId: string,
  kind: K,
  id: string,
  head: number,
  direction: "undo" | "redo",
): Promise<StudioResult<K>> {
  if (!isId(id)) return missing();
  const sql = await getSql();
  const [target] =
    direction === "undo"
      ? await sql<{ version: number | null }>`
          select max(version) as version from studio_versions
          where document_id = ${id} and version < ${head}`
      : await sql<{ version: number | null }>`
          select min(version) as version from studio_versions
          where document_id = ${id} and version > ${head}`;
  const moved = await sql`
    update studio_documents set head = ${target?.version ?? null}::int, updated_at = now()
    where id = ${id} and user_id = ${userId} and kind = ${kind} and head = ${head}
      and exists (select 1 from studio_versions
        where document_id = ${id} and version = ${target?.version ?? null}::int)
    returning id`;
  return moved.length > 0 ? readDocument(userId, kind, id) : staleOrMissing(userId, kind, id);
}

/** Deletes every version. Documents in a deleted project are kept and unlinked. */
export async function deleteDocument(
  userId: string,
  id: string,
): Promise<{ ok: true } | StudioFailure> {
  const sql = await getSql();
  const rows = await sql`
    delete from studio_documents where id = ${id} and user_id = ${userId} returning id`;
  return rows.length > 0 ? { ok: true } : missing();
}
