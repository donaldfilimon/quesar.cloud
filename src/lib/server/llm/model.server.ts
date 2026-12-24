/**
 * AI SDK language-model factory for streaming chat.
 * Keeps the same provider selection rules as `complete()` in `./index.ts`.
 */
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import type { LanguageModel } from "ai";
import { gatewayConfig, llmProvider, type LlmProviderId } from "../config.server";
import { env } from "@/lib/env.server";

export const XAI_MODEL = "grok-4.5";
export const GEMINI_MODEL = "gemini-3.7-flash";

export type StreamModel =
  | { ok: true; provider: LlmProviderId; model: string; languageModel: LanguageModel }
  | { ok: false; reason: "not_configured"; message: string };

/** Resolve a streaming language model, or an honest not_configured result. */
export function getStreamModel(): StreamModel {
  let provider: LlmProviderId | null;
  try {
    provider = llmProvider();
  } catch (error) {
    return { ok: false, reason: "not_configured", message: (error as Error).message };
  }
  if (provider === null) {
    return {
      ok: false,
      reason: "not_configured",
      message: "No model provider is configured in this environment.",
    };
  }
  if (provider === "xai") {
    const apiKey = env("XAI_API_KEY");
    if (!apiKey)
      return { ok: false, reason: "not_configured", message: "The xAI key is not configured." };
    const xai = createXai({ apiKey });
    return {
      ok: true,
      provider: "xai",
      model: XAI_MODEL,
      languageModel: xai(XAI_MODEL),
    };
  }
  const gateway = gatewayConfig();
  if (!gateway) {
    return {
      ok: false,
      reason: "not_configured",
      message: "The Cloudflare AI Gateway is not configured.",
    };
  }
  // Gateway URL is the full …/chat/completions endpoint; OpenAI SDK wants the /v1 root.
  const baseURL = gateway.url.replace(/\/chat\/completions\/?$/, "");
  const openai = createOpenAI({
    apiKey: gateway.token,
    baseURL,
    headers: {
      "cf-aig-gateway-id": gateway.gatewayId,
      "cf-aig-collect-log-payload": "false",
      "cf-aig-skip-cache": "true",
      "cf-aig-request-timeout": "25000",
      "cf-aig-max-attempts": "2",
    },
    name: "cloudflare-ai-gateway",
  });
  return {
    ok: true,
    provider: "gemini",
    model: GEMINI_MODEL,
    // `.chat`: the gateway endpoint is chat completions; the default is the Responses API.
    languageModel: openai.chat(`google/${GEMINI_MODEL}`),
  };
}
