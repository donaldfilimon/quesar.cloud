import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { getSql } from "@/lib/db";
import { purgeUserData } from "./account-deletion.server";
import {
  MAX_KEYS,
  createKey,
  handleArtifactList,
  handleArtifactRead,
  listKeys,
  revokeKey,
} from "./api-keys.server";
import { saveDocument } from "./studio.server";

beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

const request = (authorization?: string) =>
  new Request("https://quesar.cloud/api/v1/artifacts", {
    headers: authorization ? { authorization } : {},
  });

async function newKey(userId: string) {
  const created = await createKey(userId, "ci", 30);
  if (!created.ok) throw new Error(created.message);
  return created.key;
}

async function artifact(userId: string, title: string) {
  const content = { title, format: "text", body: `body of ${title}` };
  const saved = await saveDocument(userId, { kind: "artifact", content });
  if (!saved.ok) throw new Error(saved.message);
  return saved.document.id;
}

describe("API keys", () => {
  it("reads only the owner's artifacts", async () => {
    const owner = randomUUID();
    const other = randomUUID();
    const mine = await artifact(owner, "mine");
    const theirs = await artifact(other, "theirs");
    const agent = await saveDocument(owner, {
      kind: "agent",
      content: { title: "a", description: "", instructions: "i", tools: [] },
    });
    if (!agent.ok) throw new Error(agent.message);
    const bearer = `Bearer ${await newKey(owner)}`;
    const list = await handleArtifactList(request(bearer));
    expect(list.headers.get("cache-control")).toBe("no-store");
    expect(list.headers.get("access-control-allow-origin")).toBeNull();
    expect(await list.json()).toMatchObject({ artifacts: [{ id: mine, title: "mine" }] });
    expect(await (await handleArtifactRead(request(bearer), mine)).json()).toMatchObject({
      body: "body of mine",
      version: 1,
    });
    expect((await handleArtifactRead(request(bearer), theirs)).status).toBe(404);
    expect((await handleArtifactRead(request(bearer), agent.document.id)).status).toBe(404);
    expect((await listKeys(owner))[0].lastUsedAt).not.toBeNull();
  });

  it("stores no usable key and never lists one", async () => {
    const owner = randomUUID();
    const key = await newKey(owner);
    const sql = await getSql();
    const rows = await sql`select * from api_keys where user_id = ${owner}`;
    expect(JSON.stringify([rows, await listKeys(owner)])).not.toContain(key.slice(4, 40));
  });

  it("refuses a missing, malformed, unknown, revoked or expired key", async () => {
    const owner = randomUUID();
    const revoked = await newKey(owner);
    const [{ id }] = await listKeys(owner);
    expect(await revokeKey(randomUUID(), id)).toEqual({ ok: false });
    expect((await handleArtifactList(request(`Bearer ${revoked}`))).status).toBe(200);
    expect(await revokeKey(owner, id)).toEqual({ ok: true });
    const expired = await newKey(owner);
    const sql = await getSql();
    await sql`update api_keys set expires_at = now() where user_id = ${owner}`;
    const unknown = `qsr_${randomBytes(32).toString("base64url")}`;
    for (const value of [undefined, "Bearer x", `Basic ${expired}`, `Bearer ${unknown}`])
      expect((await handleArtifactList(request(value))).status).toBe(401);
    for (const key of [revoked, expired])
      expect((await handleArtifactList(request(`Bearer ${key}`))).status).toBe(401);
  });

  it("caps keys, limits requests, and removes keys with the account", async () => {
    const owner = randomUUID();
    const bearer = `Bearer ${await newKey(owner)}`;
    for (let i = 1; i < MAX_KEYS; i += 1) await newKey(owner);
    expect(await createKey(owner, "extra", 30)).toMatchObject({ ok: false });
    const statuses = new Set<number>();
    for (let i = 0; i < 125 && !statuses.has(429); i += 1)
      statuses.add((await handleArtifactList(request(bearer))).status);
    expect([...statuses]).toEqual([200, 429]);
    expect((await purgeUserData(owner)).deleted.api_keys).toBe(MAX_KEYS);
    expect(await listKeys(owner)).toEqual([]);
  });
});
