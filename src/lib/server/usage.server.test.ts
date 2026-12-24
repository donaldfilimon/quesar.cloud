import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, expect, it } from "vitest";
import { sealConversationAudit } from "@/lib/console.server";
import { getSql } from "@/lib/db";
import { usageFor } from "./usage.server";

beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

const content = { messages: [{ role: "user" as const, content: "q" }], reply: "a" };
const thread = () => ({ conversationId: randomUUID(), surface: "desk" as const, variant: null });

it("sums what the provider reported and counts the rest as unmeasured", async () => {
  const owner = randomUUID();
  await sealConversationAudit(owner, content, "xai", "m", thread(), {
    inputTokens: 100,
    outputTokens: 20,
    durationMs: 400,
  });
  await sealConversationAudit(owner, content, "xai", "m", thread(), { durationMs: 600 });
  await sealConversationAudit(owner, content, "xai", "m");
  await sealConversationAudit(randomUUID(), content, "xai", "m", thread());
  const usage = await usageFor(owner);
  const base = { provider: "xai", model: "m" };
  expect(usage.groups).toEqual([
    {
      ...base,
      surface: "desk",
      exchanges: 2,
      measured: 1,
      inputTokens: 100,
      outputTokens: 20,
      averageMs: 500,
    },
    {
      ...base,
      surface: null,
      exchanges: 1,
      measured: 0,
      inputTokens: 0,
      outputTokens: 0,
      averageMs: null,
    },
  ]);
  expect(usage.days).toEqual([{ day: new Date().toISOString().slice(0, 10), exchanges: 3 }]);
});

it("stores an impossible figure as unknown, and leaves out expired audits", async () => {
  const owner = randomUUID();
  const audit = await sealConversationAudit(owner, content, "xai", "m", undefined, {
    inputTokens: Number.NaN,
    outputTokens: -1,
    durationMs: 1.4,
  });
  expect((await usageFor(owner)).groups).toMatchObject([{ measured: 0, averageMs: 1 }]);
  const sql = await getSql();
  await sql`update conversation_audits set expires_at = now() where id = ${audit.id}`;
  expect(await usageFor(owner)).toEqual({ groups: [], days: [] });
});
