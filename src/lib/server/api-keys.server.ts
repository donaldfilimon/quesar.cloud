/**
 * Read-only API keys and the `/api/v1` handlers they open.
 *
 * A key reads its owner's artifacts and nothing else: no conversations, audits, notes
 * or writes. It is accepted only as a bearer token, never from a cookie or the URL, and
 * the responses carry no CORS headers, so no other site's page can read them.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";
import { listDocuments, readDocument } from "@/lib/server/studio.server";

export const MAX_KEYS = 10;
export const KEY_DAYS = [30, 90, 365] as const;
const KEY = /^qsr_[A-Za-z0-9_-]{43}$/;

export interface ApiKeySummary {
  id: string;
  name: string;
  /** The key's last four characters. */
  hint: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const iso = (value: unknown) => new Date(value as string).toISOString();

export async function listKeys(userId: string): Promise<ApiKeySummary[]> {
  const sql = await getSql();
  const rows = await sql<Record<string, string | null>>`
    select id, name, hint, created_at, expires_at, last_used_at from api_keys
    where user_id = ${userId} order by created_at desc, id`;
  return rows.map((row) => ({
    id: row.id as string,
    name: row.name as string,
    hint: row.hint as string,
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    lastUsedAt: row.last_used_at ? iso(row.last_used_at) : null,
  }));
}

/** The returned `key` is the only copy; it cannot be shown again. */
export async function createKey(
  userId: string,
  name: string,
  days: (typeof KEY_DAYS)[number],
): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const key = `qsr_${randomBytes(32).toString("base64url")}`;
  const sql = await getSql();
  const rows = await sql`
    insert into api_keys (id, user_id, name, key_hash, hint, expires_at)
    select ${randomUUID()}, ${userId}, ${name}, ${hash(key)}, ${key.slice(-4)},
      now() + make_interval(days => ${days}::int)
    where (select count(*) from api_keys where user_id = ${userId}) < ${MAX_KEYS}
    returning id`;
  return rows.length > 0
    ? { ok: true, key }
    : { ok: false, message: `You have ${MAX_KEYS} keys. Revoke one to add another.` };
}

/** Revoking deletes the row, so the next request with the key is refused. */
export async function revokeKey(userId: string, id: string): Promise<{ ok: boolean }> {
  const sql = await getSql();
  const rows = await sql`
    delete from api_keys where id = ${id} and user_id = ${userId} returning id`;
  return { ok: rows.length > 0 };
}

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

async function authorize(request: Request): Promise<{ userId: string } | Response> {
  const { LIMITS, clientSubject, hit } = await import("@/lib/server/rate-limit.server");
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (KEY.test(token)) {
    const sql = await getSql();
    const [row] = await sql<{ user_id: string }>`
      update api_keys set last_used_at = now()
      where key_hash = ${hash(token)} and expires_at > now() returning user_id`;
    if (row) {
      const gate = await hit("api", row.user_id, LIMITS.api);
      return gate.allowed
        ? { userId: row.user_id }
        : reply(429, { error: "Too many requests." }, { "Retry-After": "60" });
    }
  }
  const gate = await hit("api-refused", clientSubject(request), LIMITS.api);
  if (!gate.allowed) return reply(429, { error: "Too many requests." }, { "Retry-After": "60" });
  return reply(
    401,
    { error: "Send a valid API key as a bearer token." },
    { "WWW-Authenticate": "Bearer" },
  );
}

/** GET /api/v1/artifacts */
export async function handleArtifactList(request: Request): Promise<Response> {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;
  const list = await listDocuments(auth.userId, "artifact");
  if (!list.ok) return reply(503, { error: list.message });
  return reply(200, {
    artifacts: list.documents.map(({ id, title, projectId, updatedAt }) => ({
      id,
      title,
      projectId,
      updatedAt,
    })),
  });
}

/** GET /api/v1/artifacts/{id} */
export async function handleArtifactRead(request: Request, id: string): Promise<Response> {
  const auth = await authorize(request);
  if (auth instanceof Response) return auth;
  const found = await readDocument(auth.userId, "artifact", id);
  if (!found.ok)
    return reply(found.reason === "not_found" ? 404 : 503, { error: found.message });
  const { content, projectId, head, updatedAt } = found.document;
  const { title, format, body } = content;
  return reply(200, { id, title, format, body, projectId, version: head, updatedAt });
}
