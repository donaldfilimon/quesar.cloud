import { createServerFn } from "@/framework/server-fn";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { catalogHits, localDeskReply } from "@/lib/catalog-search";
import { DESK_SYSTEM, type DeskId } from "@/lib/chat-surfaces";

export const desks = [
  { id: "abbey", name: "Abbey", line: "Care first. Scaffold the next step." },
  { id: "aviva", name: "Aviva", line: "Clarity always. No borrowed certainty." },
  { id: "abi", name: "Abi", line: "Competence. Route to what the ledger can prove." },
  { id: "quesar", name: "Quesar", line: "Inspect the stack. Name what is current." },
  { id: "wdbx", name: "WDBX", line: "Retrieve from the on-site catalog, then cite." },
] as const;

export type { DeskId };

const input = z.object({
  desk: z.enum(["abbey", "aviva", "abi", "quesar", "wdbx"]),
  prompt: z.string().trim().min(1).max(1200),
});

export const askDesk = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((value: unknown) => input.parse(value))
  .handler(async ({ data, context }) => {
    const hits = catalogHits(data.prompt);
    const local = {
      ok: true as const,
      mode: "local" as const,
      desk: data.desk,
      text: localDeskReply(data.desk, hits),
      hits,
    };
    const { status } = await import("@/lib/server/llm");
    // Unconfigured: the desk answers from the catalog and says so (localDeskReply names it).
    if (!status().configured) return local;
    const { runChat } = await import("@/lib/console.server");
    const catalog = hits.map((item) => `${item.title} (${item.href}): ${item.excerpt}`).join("\n");
    const result = await runChat(
      context.userId,
      [{ role: "user", content: `Catalog hits:\n${catalog}\n\nOperator: ${data.prompt}` }],
      { systemPrompt: DESK_SYSTEM[data.desk], maxTokens: 320 },
    );
    if (!result.ok) return result;
    return { ...result, mode: "model" as const, desk: data.desk, hits };
  });
