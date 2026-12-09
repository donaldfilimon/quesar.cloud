import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/isolation.server", () => ({
  assertSameSiteRequest: vi.fn(),
}));

vi.mock("@/lib/auth/verify.server", () => ({
  requireUserId: vi.fn(async () => "user-1"),
}));

vi.mock("@/lib/server/crypto.server", () => ({
  encryptionConfigured: () => true,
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

import { handleChatRequest } from "./chat.server";

afterEach(() => {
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
});
