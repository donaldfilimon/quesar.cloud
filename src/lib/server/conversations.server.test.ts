import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listOwnAudits, sealConversationAudit, type ChatTurn } from "@/lib/console.server";
import { getSql } from "@/lib/db";
import { purgeUserData } from "./account-deletion.server";
import {
  deleteConversation,
  fileConversation,
  listConversations,
  readConversation,
  searchConversations,
} from "./conversations.server";
import { deleteDocument, saveDocument } from "./studio.server";

const newUser = () => `test-${randomUUID()}`;
beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  delete process.env.APP_ENCRYPTION_KEY_PREVIOUS;
});

/** Seal exchanges as `/api/chat` does: each audit carries the turns so far. */
async function converse(userId: string, questions: string[], id: string = randomUUID()) {
  const messages: ChatTurn[] = [];
  for (const content of questions) {
    messages.push({ role: "user", content });
    const reply = `re: ${content}`;
    await sealConversationAudit(userId, { messages, reply }, "xai", "mock", {
      conversationId: id,
      surface: "desk",
      variant: "wdbx",
    });
    messages.push({ role: "assistant", content: reply });
  }
  return id;
}

describe("conversation history", () => {
  it("rebuilds every exchange in order from the sealed audits", async () => {
    const owner = newUser();
    const questions = Array.from({ length: 8 }, (_, i) => `question ${i}`);
    const id = await converse(owner, questions);
    const result = await readConversation(owner, id);
    if (!result.ok) throw new Error(result.message);
    expect(result.conversation).toMatchObject({ id, surface: "desk", variant: "wdbx" });
    expect(result.conversation.messages.map((message) => message.text)).toEqual(
      questions.flatMap((question) => [question, `re: ${question}`]),
    );
  });

  it("lists newest first per surface, titled by the first question", async () => {
    const owner = newUser();
    const first = await converse(owner, ["alpha   question", "later"]);
    const second = await converse(owner, ["x".repeat(200)]);
    await sealConversationAudit(owner, { messages: [], reply: "r" }, "xai", "mock"); // no thread
    const list = await listConversations(owner, "desk");
    if (!list.ok) throw new Error(list.message);
    expect(list.conversations.map((item) => item.id)).toEqual([second, first]);
    expect(list.conversations[1]).toMatchObject({ title: "alpha question", exchanges: 2 });
    expect(list.conversations[0].title).toHaveLength(80);
    expect(await listConversations(owner, "console")).toEqual({ ok: true, conversations: [] });
  });

  it("never shows, reads or deletes another user's conversation, even under a shared id", async () => {
    const owner = newUser();
    const other = newUser();
    const id = await converse(owner, ["owner secret"]);
    expect(await readConversation(other, id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(await deleteConversation(other, id)).toMatchObject({ ok: false, reason: "not_found" });
    await converse(other, ["other question"], id);
    const read = await readConversation(other, id);
    expect(JSON.stringify(read)).toContain("other question");
    expect(JSON.stringify(read)).not.toContain("owner secret");
    expect(await deleteConversation(other, id)).toEqual({ ok: true, deleted: 1 });
    expect(await readConversation(owner, id)).toMatchObject({ ok: true });
  });

  it("deletes the conversation's audits, logging each, and hides expired ones", async () => {
    const owner = newUser();
    const id = await converse(owner, ["one", "two"]);
    expect(await deleteConversation(owner, id)).toEqual({ ok: true, deleted: 2 });
    expect(await listOwnAudits(owner)).toEqual([]);
    const sql = await getSql();
    const log = await sql`select 1 from audit_access_events
      where actor_user_id = ${owner} and action = 'delete' and outcome = 'succeeded'`;
    expect(log).toHaveLength(2);
    const old = await converse(owner, ["old"]);
    await sql`update conversation_audits set expires_at = now() where conversation_id = ${old}`;
    expect(await readConversation(owner, old)).toMatchObject({ reason: "not_found" });
    expect(await listConversations(owner, "desk")).toEqual({ ok: true, conversations: [] });
  });

  it("fails closed on a bad id, a missing key and a lost key", async () => {
    const owner = newUser();
    const id = await converse(owner, ["sealed"]);
    expect(await readConversation(owner, "' or 1=1")).toMatchObject({ reason: "invalid" });
    process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await readConversation(owner, id)).toMatchObject({ reason: "undecryptable" });
    expect(await listConversations(owner, "desk")).toMatchObject({
      conversations: [{ id, title: null }],
    });
    delete process.env.APP_ENCRYPTION_KEY;
    expect(await readConversation(owner, id)).toMatchObject({
      reason: "encryption_not_configured",
    });
  });

  it("searches questions and replies of the owner's conversations only", async () => {
    const owner = newUser();
    const other = newUser();
    const id = await converse(owner, ["Plan the Heron launch", "And then?"]);
    await converse(owner, ["something else"]);
    await converse(other, ["heron too"]);
    const found = { ok: true, conversations: [{ id, exchanges: 2 }], complete: true };
    expect(await searchConversations(owner, "desk", " heron ")).toMatchObject(found);
    expect(await searchConversations(owner, "desk", "re: and then")).toMatchObject(found);
    expect(await searchConversations(owner, "console", "heron")).toMatchObject({
      conversations: [],
    });
  });

  it("files a conversation under its owner's project only, and later turns follow", async () => {
    const owner = newUser();
    const other = newUser();
    const id = await converse(owner, ["one"]);
    const project = async (userId: string) => {
      const saved = await saveDocument(userId, {
        kind: "project",
        content: { title: "p", description: "" },
      });
      if (!saved.ok) throw new Error(saved.message);
      return saved.document.id;
    };
    const mine = await project(owner);
    expect(await fileConversation(owner, id, await project(other))).toMatchObject({ ok: false });
    expect(await fileConversation(other, id, null)).toMatchObject({ ok: false });
    expect(await fileConversation(owner, id, mine)).toEqual({ ok: true });
    await sealConversationAudit(
      owner,
      { messages: [{ role: "user", content: "two" }], reply: "re: two" },
      "xai",
      "m",
      { conversationId: id, surface: "desk", variant: null },
    );
    const sql = await getSql();
    expect(
      await sql`select distinct project_id from conversation_audits where conversation_id = ${id}`,
    ).toEqual([{ project_id: mine }]);
    expect(await listConversations(owner, undefined, { projectId: mine })).toMatchObject({
      conversations: [{ id, exchanges: 2, projectId: mine }],
    });
    await deleteDocument(owner, mine);
    expect(await listConversations(owner)).toMatchObject({
      conversations: [{ id, projectId: null }],
    });
  });

  it("goes with the account", async () => {
    const owner = newUser();
    const id = await converse(owner, ["bye"]);
    await purgeUserData(owner);
    expect(await readConversation(owner, id)).toMatchObject({ reason: "not_found" });
  });
});
