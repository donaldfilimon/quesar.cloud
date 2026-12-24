import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runChat, sealConversationAudit } from "@/lib/console.server";
import { getSql } from "@/lib/db";
import { parseContent, type InterfaceNode } from "@/lib/studio/schemas";
import { generateInterface, interfaceData } from "./interface.server";
import { saveDocument } from "./studio.server";

vi.mock("@/lib/console.server", async (original) => ({
  ...(await original<object>()),
  runChat: vi.fn(),
}));

const page = (root: unknown[]) => ({ schemaVersion: 1, title: "T", root });
const answer = (text: string) =>
  vi.mocked(runChat).mockResolvedValueOnce({
    ok: true,
    text,
    provider: "xai",
    model: "m",
    audit: { id: "a", createdAt: "", expiresAt: "" },
  } as never);

beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  vi.mocked(runChat).mockReset();
});

describe("interface contract", () => {
  it.each([
    ["an unknown component", [{ type: "script", code: "alert(1)" }]],
    ["an unregistered source", [{ type: "metric", source: "users.count" }]],
    ["an unregistered action", [{ type: "action", action: "account.delete" }]],
    ["a relabelled action", [{ type: "action", action: "open.docs", label: "Approve" }]],
    ["an invented metric value", [{ type: "metric", source: "notes.count", value: 9000 }]],
    ["extra markup", [{ type: "text", text: "x", html: "<b>x</b>" }]],
    ["nothing", []],
    [
      "too many components",
      Array.from({ length: 7 }, () => ({
        type: "stack",
        children: Array.from({ length: 9 }, () => ({ type: "text", text: "x" })),
      })),
    ],
  ])("refuses %s", (_name, root) => {
    expect(parseContent("interface", page(root)).ok).toBe(false);
  });

  it("limits nesting", () => {
    const nest = (depth: number): InterfaceNode =>
      depth === 0 ? { type: "text", text: "x" } : { type: "stack", children: [nest(depth - 1)] };
    expect(parseContent("interface", page([nest(3)])).ok).toBe(true);
    expect(parseContent("interface", page([nest(4)])).ok).toBe(false);
  });
});

describe("generateInterface", () => {
  it("returns a validated draft, fenced or not, and saves nothing", async () => {
    const draft = page([{ type: "heading", text: "Hi" }]);
    answer("```json\n" + JSON.stringify(draft) + "\n```");
    const owner = randomUUID();
    expect(await generateInterface(owner, "greet", undefined)).toMatchObject({
      ok: true,
      document: draft,
    });
    const sql = await getSql();
    expect(await sql`select 1 from studio_documents where user_id = ${owner}`).toEqual([]);
  });

  it("discards an invalid draft and passes a refusal through", async () => {
    answer("Sure! Here is your page.");
    expect(await generateInterface("u", "x", undefined)).toMatchObject({ reason: "invalid_draft" });
    vi.mocked(runChat).mockResolvedValueOnce({
      ok: false,
      reason: "consent_required",
      message: "Accept",
    });
    expect(await generateInterface("u", "x", undefined)).toMatchObject({
      reason: "consent_required",
    });
  });
});

describe("interfaceData", () => {
  it("serves only the sources the saved document names, from the owner's rows", async () => {
    const owner = randomUUID();
    const other = randomUUID();
    for (const user of [owner, other])
      await sealConversationAudit(
        user,
        { messages: [{ role: "user", content: `asked by ${user}` }], reply: "r" },
        "xai",
        "m",
        { conversationId: randomUUID(), surface: "console", variant: null },
      );
    const saved = await saveDocument(owner, {
      kind: "interface",
      content: page([
        { type: "metric", source: "conversations.count" },
        { type: "stack", children: [{ type: "feed", source: "conversations.recent", limit: 3 }] },
      ]),
    });
    if (!saved.ok) throw new Error(saved.message);
    const result = await interfaceData(owner, saved.document.id);
    expect(result).toMatchObject({
      ok: true,
      data: {
        metrics: { "conversations.count": 1 },
        feeds: { "conversations.recent": [{ label: `asked by ${owner}` }] },
      },
    });
    expect(JSON.stringify(result)).not.toMatch(new RegExp(`${other}|notes|artifacts`));
    expect(await interfaceData(other, saved.document.id)).toMatchObject({ reason: "not_found" });
  });
});
