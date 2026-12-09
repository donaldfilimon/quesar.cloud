/**
 * Authenticated streaming chat for desk, console, and persona surfaces.
 * Server-only. Uses the AI SDK `streamText` path; audited surfaces seal after
 * the model finishes — seal failure fails the stream so the client drops the reply.
 */
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { catalogHits, localDeskReply } from "@/lib/catalog-search";
import {
  CHAT_SURFACES,
  DESK_IDS,
  DESK_SYSTEM,
  PERSONA_IDS,
  PERSONA_SYSTEM,
  type ChatSurface,
  type DeskId,
  type PersonaId,
} from "@/lib/chat-surfaces";
import { isSameOriginRequest } from "@/framework/csrf";
import {
  MAX_CHAT_BYTES,
  MAX_MESSAGE_CHARS,
  MAX_TURNS,
  SYSTEM_PREAMBLE,
  getChatConsent,
  sanitizeMessages,
  sealConversationAudit,
  type ChatTurn,
} from "@/lib/console.server";
import { encryptionConfigured } from "@/lib/server/crypto.server";
import { getStreamModel } from "@/lib/server/llm/model.server";

const bodySchema = z.object({
  messages: z.array(z.unknown()),
  surface: z.enum(CHAT_SURFACES).default("console"),
  desk: z.enum(DESK_IDS).optional(),
  persona: z.enum(PERSONA_IDS).optional(),
});

function jsonError(status: number, message: string, reason?: string) {
  return Response.json({ error: message, reason }, { status });
}

function textFromUiMessages(messages: UIMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of messages) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    const text = message.parts
      .filter((part): part is { type: "text"; text: string } => part.type === "text")
      .map((part) => part.text)
      .join("")
      .trim();
    if (!text || text.length > MAX_MESSAGE_CHARS) continue;
    turns.push({ role: message.role, content: text });
  }
  return turns.slice(-MAX_TURNS);
}

function lastUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message?.role !== "user") continue;
    const text = message.parts
      .filter((part): part is { type: "text"; text: string } => part.type === "text")
      .map((part) => part.text)
      .join("")
      .trim();
    if (text) return text;
  }
  return "";
}

function systemFor(surface: ChatSurface, desk?: DeskId, persona?: PersonaId) {
  if (surface === "desk") return DESK_SYSTEM[desk ?? "abbey"];
  if (surface === "persona") return PERSONA_SYSTEM[persona ?? "abi"];
  return "";
}

function maxTokensFor(surface: ChatSurface) {
  if (surface === "desk") return 320;
  if (surface === "persona") return 280;
  return 900;
}

async function requireChatUser(): Promise<
  { ok: true; userId: string } | { ok: false; response: Response }
> {
  try {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    const { requireUserId } = await import("@/lib/auth/verify.server");
    assertSameSiteRequest();
    const userId = await requireUserId();
    return { ok: true, userId };
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 401;
    const message = error instanceof Error ? error.message : "Unauthorized";
    return { ok: false, response: jsonError(status || 401, message) };
  }
}

async function preflightAudited(userId: string): Promise<Response | null> {
  if (!encryptionConfigured()) {
    return jsonError(
      503,
      "Model requests are off because audit encryption (APP_ENCRYPTION_KEY) is not configured.",
      "encryption_not_configured",
    );
  }
  const consent = await getChatConsent(userId);
  if (!consent.accepted) {
    return jsonError(
      403,
      "Accept the current conversation audit policy before the first chat.",
      "consent_required",
    );
  }
  return null;
}

function localDeskStream(desk: DeskId, prompt: string) {
  const hits = catalogHits(prompt);
  const text = localDeskReply(desk, hits);
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      const id = crypto.randomUUID();
      writer.write({ type: "text-start", id });
      writer.write({ type: "text-delta", id, delta: text });
      writer.write({ type: "text-end", id });
      writer.write({
        type: "data-catalog",
        data: { hits, mode: "local" as const, desk },
      });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

/** POST /api/chat */
export async function handleChatRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "Forbidden: cross-site request blocked");
  }

  const auth = await requireChatUser();
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, "The conversation could not be read.", "invalid");
  }

  let size: number;
  try {
    size = new TextEncoder().encode(JSON.stringify(raw ?? null)).byteLength;
  } catch {
    return jsonError(400, "The conversation could not be read.", "invalid");
  }
  if (size > MAX_CHAT_BYTES) {
    return jsonError(413, "The conversation is too long. Clear it and start again.", "too_large");
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, "The conversation could not be read.", "invalid");
  }

  const surface = parsed.data.surface;
  const desk = parsed.data.desk ?? "abbey";
  const persona = parsed.data.persona ?? "abi";
  const uiMessages = parsed.data.messages as UIMessage[];
  const turns = textFromUiMessages(uiMessages);
  const sanitized = sanitizeMessages(turns);
  if (!sanitized.some((message) => message.role === "user")) {
    return jsonError(400, "At least one message is required.", "invalid");
  }

  const model = getStreamModel();
  if (!model.ok) {
    if (surface === "desk") {
      return localDeskStream(desk, lastUserText(uiMessages));
    }
    return jsonError(503, model.message, "llm_not_configured");
  }

  // Any live model path (desk / console / persona) seals an audit — same consent gate.
  const blocked = await preflightAudited(auth.userId);
  if (blocked) return blocked;

  const { hit, LIMITS } = await import("@/lib/server/rate-limit.server");
  const gate = await hit("llm", auth.userId, LIMITS.llm);
  if (!gate.allowed) {
    return jsonError(
      429,
      "Too many requests in a short time. Wait a minute and try again.",
      "rate_limited",
    );
  }

  const searchCatalog = tool({
    description:
      "Search the on-site architecture catalog with lexical overlap. Prefer this before claiming product facts.",
    inputSchema: z.object({
      query: z.string().trim().min(1).max(400),
    }),
    execute: async ({ query }) => ({ hits: catalogHits(query) }),
  });

  const systemExtra = systemFor(surface, desk, persona);
  const system = systemExtra ? `${SYSTEM_PREAMBLE}\n\n${systemExtra}` : SYSTEM_PREAMBLE;

  const result = streamText({
    model: model.languageModel,
    system,
    messages: await convertToModelMessages(uiMessages),
    maxOutputTokens: maxTokensFor(surface),
    temperature: 0.4,
    tools: surface === "desk" ? { searchCatalog } : undefined,
    abortSignal: AbortSignal.timeout(30_000),
  });

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.merge(
        result.toUIMessageStream({
          onError: () =>
            "The response could not be generated right now. Try again in a moment.",
        }),
      );
      const text = await result.text;
      try {
        const audit = await sealConversationAudit(
          auth.userId,
          { messages: sanitized, reply: text },
          model.provider,
          model.model,
        );
        writer.write({
          type: "data-audit",
          data: audit,
        });
      } catch {
        console.error("Conversation audit could not be stored.");
        throw new Error(
          "The response was withheld because its audit record could not be stored.",
        );
      }
      if (surface === "desk") {
        writer.write({
          type: "data-catalog",
          data: {
            hits: catalogHits(lastUserText(uiMessages)),
            mode: "model" as const,
            desk,
          },
        });
      }
    },
  });

  return createUIMessageStreamResponse({ stream });
}
