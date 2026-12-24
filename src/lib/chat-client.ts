/** Browser-side helpers for `/api/chat` conversations. */
import type { ConversationMessage } from "@/lib/conversations";

const FALLBACK = "The request failed. Try again in a moment.";

/** `/api/chat` refuses with `{ error, reason }` JSON, which the AI SDK surfaces as raw text. */
export function chatErrorText(message: string | undefined): string {
  if (!message) return FALLBACK;
  if (!message.trimStart().startsWith("{")) return message.length > 300 ? FALLBACK : message;
  try {
    const { error } = JSON.parse(message) as { error?: unknown };
    return typeof error === "string" && error ? error : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

export function conversationMarkdown(
  title: string,
  messages: Pick<ConversationMessage, "role" | "text">[],
): string {
  const turns = messages.map(
    ({ role, text }) => `## ${role === "user" ? "You" : "Assistant"}\n\n${text.trim()}`,
  );
  return `${[`# ${title}`, ...turns].join("\n\n")}\n`;
}
