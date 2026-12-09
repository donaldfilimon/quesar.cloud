import { afterEach, describe, expect, it } from "vitest";
import { getStreamModel } from "./model.server";

const KEYS = [
  "XAI_API_KEY",
  "LLM_PROVIDER",
  "CLOUDFLARE_AI_GATEWAY_URL",
  "CLOUDFLARE_AI_GATEWAY_TOKEN",
  "CLOUDFLARE_AI_GATEWAY_ID",
];

afterEach(() => {
  for (const key of KEYS) delete process.env[key];
});

describe("getStreamModel", () => {
  it("reports not_configured when no provider is set", () => {
    const result = getStreamModel();
    expect(result).toMatchObject({ ok: false, reason: "not_configured" });
  });

  it("builds an xAI language model when the key is set", () => {
    process.env.XAI_API_KEY = "k";
    const result = getStreamModel();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBe("xai");
    expect(result.model).toBe("grok-4.5");
    expect(result.languageModel).toBeTruthy();
  });

  it("builds a Gemini gateway model when only the gateway is configured", () => {
    process.env.CLOUDFLARE_AI_GATEWAY_URL =
      "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions";
    process.env.CLOUDFLARE_AI_GATEWAY_TOKEN = "t";
    process.env.CLOUDFLARE_AI_GATEWAY_ID = "g";
    const result = getStreamModel();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBe("gemini");
    expect(result.model).toBe("gemini-3.7-flash");
  });
});
