import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/isolation.server", () => ({
  assertSameSiteRequest: vi.fn(),
}));

vi.mock("@/lib/auth/verify.server", () => ({
  requireUserId: vi.fn(async () => "user-1"),
}));

vi.mock("@/lib/console.server", async () => {
  const actual = await vi.importActual<typeof import("@/lib/console.server")>(
    "@/lib/console.server",
  );
  return {
    ...actual,
    getChatConsent: vi.fn(async () => ({
      policyVersion: actual.CHAT_AUDIT_POLICY_VERSION,
      accepted: true,
      consentedAt: new Date().toISOString(),
      withdrawnAt: null,
    })),
    sealConversationAudit: vi.fn(async () => ({
      id: "00000000-0000-4000-8000-000000000001",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })),
  };
});

const stream = vi.hoisted(() => ({ model: null as unknown }));
vi.mock("@/lib/server/llm/model.server", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/llm/model.server")>(
    "@/lib/server/llm/model.server",
  );
  return {
    ...actual,
    getStreamModel: () =>
      stream.model
        ? { ok: true, provider: "xai", model: "mock", languageModel: stream.model }
        : actual.getStreamModel(),
  };
});
vi.mock("@/lib/server/rate-limit.server", () => ({
  LIMITS: { llm: {} },
  hit: vi.fn(async () => ({ allowed: true, remaining: 1 })),
}));

import { sealConversationAudit } from "@/lib/console.server";
import { handleChatRequest } from "./chat.server";
import { saveDocument } from "./studio.server";

process.env.APP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const REPLY = "cobalt-heron-9902";
const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const textChunks = [
  { type: "text-start" as const, id: "t" },
  { type: "text-delta" as const, id: "t", delta: REPLY },
  { type: "text-end" as const, id: "t" },
  { type: "finish" as const, finishReason: { unified: "stop" as const, raw: "stop" }, usage },
];
function mockModel(...steps: unknown[][]) {
  let call = 0;
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: (steps[call++] ?? steps.at(-1)) as typeof textChunks,
      }),
    }),
  });
  stream.model = model;
  return model;
}
const user = (id: string, text: string) => ({ id, role: "user", parts: [{ type: "text", text }] });

afterEach(() => {
  stream.model = null;
  vi.mocked(sealConversationAudit).mockClear();
  for (const key of [
    "XAI_API_KEY",
    "LLM_PROVIDER",
    "CLOUDFLARE_AI_GATEWAY_URL",
    "CLOUDFLARE_AI_GATEWAY_TOKEN",
    "CLOUDFLARE_AI_GATEWAY_ID",
  ]) {
    delete process.env[key];
  }
});

function request(body: unknown, origin = "http://localhost:8080") {
  return new Request(`${origin}/api/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify(body),
  });
}

describe("handleChatRequest", () => {
  it("refuses cross-site scripted posts", async () => {
    const res = await handleChatRequest(
      new Request("http://localhost:8080/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns a local desk stream when no model is configured", async () => {
    const res = await handleChatRequest(
      request({
        surface: "desk",
        desk: "wdbx",
        messages: [
          {
            id: "m1",
            role: "user",
            parts: [{ type: "text", text: "What is WDBX?" }],
          },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toMatch(/text\/event-stream|octet-stream|json/);
  });

  it("reports llm_not_configured for console without a provider", async () => {
    const res = await handleChatRequest(
      request({
        surface: "console",
        messages: [
          {
            id: "m1",
            role: "user",
            parts: [{ type: "text", text: "Hello" }],
          },
        ],
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).toBe("llm_not_configured");
  });

  it("sends no reply text until the audit is stored", async () => {
    mockModel(textChunks);
    let store!: () => void;
    vi.mocked(sealConversationAudit).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          store = () => resolve({ id: "00000000-0000-4000-8000-000000000002", createdAt: "2026-01-01", expiresAt: "2027-01-01" });
        }),
    );
    const res = await handleChatRequest(
      request({ surface: "console", messages: [user("m1", "Hello")] }),
    );
    let seen = "";
    const done = res.body!.pipeThrough(new TextDecoderStream()).pipeTo(
      new WritableStream({
        write(chunk) {
          seen += chunk;
        },
      }),
    );
    await vi.waitFor(() => expect(sealConversationAudit).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).not.toContain(REPLY);
    store();
    await done;
    expect(seen).toContain(REPLY);
  });

  it("withholds the reply, and says why, when the audit cannot be stored", async () => {
    mockModel(textChunks);
    vi.mocked(sealConversationAudit).mockRejectedValueOnce(new Error("db password leaked"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const res = await handleChatRequest(
      request({ surface: "console", messages: [user("m1", "Hello")] }),
    );
    const body = await res.text();
    expect(body).not.toContain(REPLY);
    expect(body).not.toContain("db password");
    expect(body).toContain("withheld because its audit record could not be stored");
  });

  it("audits exactly the turns the model was given", async () => {
    const model = mockModel(textChunks);
    const messages = [
      { id: "s", role: "system", parts: [{ type: "text", text: "client-system-prompt" }] },
      user("long", "x".repeat(16_001)),
      ...Array.from({ length: 14 }, (_, i) => user(`m${i}`, `turn-${i}`)),
    ];
    const res = await handleChatRequest(request({ surface: "console", messages }));
    await res.text();
    const sent = model.doStreamCalls[0].prompt
      .filter((message) => message.role !== "system")
      .map((message) =>
        (message.content as { text: string }[]).map((part) => part.text).join(""),
      );
    const audited = vi.mocked(sealConversationAudit).mock.calls[0][1].messages;
    expect(audited).toHaveLength(12);
    expect(sent).toEqual(audited.map((turn) => turn.content));
    expect(JSON.stringify(model.doStreamCalls[0].prompt)).not.toContain("client-system-prompt");
    expect(model.doStreamCalls[0].providerOptions).toEqual({ xai: { store: false } });
  });

  it("runs an owner's agent with its stored instructions and only its granted tools", async () => {
    const save = async (tools: string[]) => {
      const saved = await saveDocument("user-1", {
        kind: "agent",
        content: { title: "A", description: "", instructions: "Answer as a pirate.", tools },
      });
      if (!saved.ok) throw new Error(saved.message);
      return saved.document.id;
    };
    const run = async (agentId: string) => {
      const model = mockModel(textChunks);
      const body = { surface: "agent", agentId, messages: [user("m1", "Hello")] };
      const response = await handleChatRequest(request(body));
      return { status: response.status, text: await response.text(), calls: model.doStreamCalls };
    };
    const plain = await run(await save([]));
    expect(JSON.stringify(plain.calls[0].prompt)).toContain("Answer as a pirate.");
    expect(plain.calls[0].tools ?? []).toEqual([]);
    expect(vi.mocked(sealConversationAudit).mock.calls[0][1]).toMatchObject({
      instructions: "Answer as a pirate.",
    });
    expect(vi.mocked(sealConversationAudit).mock.calls[0][5]).toEqual({
      inputTokens: usage.inputTokens.total,
      outputTokens: usage.outputTokens.total,
      durationMs: expect.any(Number),
    });
    const granted = await run(await save(["searchCatalog"]));
    expect(granted.calls[0].tools?.map((item) => item.name)).toEqual(["searchCatalog"]);
    const foreign = await run("00000000-0000-4000-8000-0000000000bb");
    expect(foreign.status).toBe(404);
    expect(foreign.calls).toHaveLength(0);
  });

  it("links the audit to its conversation and refuses a malformed id", async () => {
    mockModel(textChunks);
    const conversationId = "00000000-0000-4000-8000-0000000000aa";
    const body = { surface: "desk", desk: "wdbx", messages: [user("m1", "Hello")] };
    await (await handleChatRequest(request({ ...body, conversationId }))).text();
    expect(vi.mocked(sealConversationAudit).mock.calls[0][4]).toEqual({
      conversationId,
      surface: "desk",
      variant: "wdbx",
    });
    expect((await handleChatRequest(request({ ...body, conversationId: "x" }))).status).toBe(400);
  });

  it("answers in text after the desk searches the catalog", async () => {
    mockModel(
      [
        {
          type: "tool-call",
          toolCallId: "c",
          toolName: "searchCatalog",
          input: JSON.stringify({ query: "wdbx" }),
        },
        { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage },
      ],
      textChunks,
    );
    const res = await handleChatRequest(
      request({ surface: "desk", desk: "wdbx", messages: [user("m1", "What is WDBX?")] }),
    );
    expect(await res.text()).toContain(REPLY);
    expect(vi.mocked(sealConversationAudit).mock.calls[0][1].reply).toBe(REPLY);
  });

  it("reports a provider failure without its details and stores no audit", async () => {
    stream.model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("upstream key sk-123 rejected");
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handleChatRequest(
      request({ surface: "console", messages: [user("m1", "Hello")] }),
    );
    const body = await res.text();
    expect(body).toContain("could not be generated right now");
    expect(body).not.toContain("sk-123");
    expect(sealConversationAudit).not.toHaveBeenCalled();
  });
});
