/**
 * The lab: one prompt sent to two or three of the owner's agents. Replies, timings and
 * failures are recorded here, on the server, and cannot be edited afterwards; the owner
 * can add only a preference and notes. Every run is an ordinary audited model call.
 */
import { runChat } from "@/lib/console.server";
import { readDocument, saveDocument, type StudioResult } from "@/lib/server/studio.server";
import { AGENT_PROMPT } from "@/lib/chat-surfaces";
import type { ExperimentDocument } from "@/lib/studio/schemas";

type Refusal = { ok: false; reason: string; message: string };

export async function runExperiment(
  userId: string,
  {
    prompt,
    agentIds,
    projectId = null,
  }: { prompt: string; agentIds: string[]; projectId?: string | null },
): Promise<StudioResult<"experiment"> | Refusal> {
  const agents: { id: string; title: string; instructions: string }[] = [];
  for (const id of new Set(agentIds)) {
    const agent = await readDocument(userId, "agent", id);
    if (!agent.ok) return agent;
    const { title, instructions } = agent.document.content;
    agents.push({ id, title, instructions });
  }
  if (agents.length < 2)
    return { ok: false, reason: "invalid", message: "Choose at least two different agents." };

  const results = await Promise.all(
    agents.map(async ({ id, title, instructions }) => {
      const started = performance.now();
      const result = await runChat(userId, [{ role: "user", content: prompt }], {
        systemPrompt: `${AGENT_PROMPT}\n\n${instructions}`,
        maxTokens: 900,
        instructions,
      });
      return { id, title, result, elapsedMs: Math.round(performance.now() - started) };
    }),
  );
  const refused = results.find(({ result }) => !result.ok)?.result;
  if (refused && !refused.ok && results.every(({ result }) => !result.ok)) return refused;

  const content: ExperimentDocument = {
    title: prompt.replace(/\s+/g, " ").trim().slice(0, 80).trim(),
    prompt,
    ranAt: new Date().toISOString(),
    runs: results.map(({ id, title, result, elapsedMs }) => ({
      agentId: id,
      agentTitle: title,
      elapsedMs,
      ...(result.ok
        ? {
            ok: true as const,
            reply: result.text,
            model: `${result.provider} / ${result.model}`,
            auditId: result.audit.id,
          }
        : { ok: false as const, message: result.message }),
    })),
    preferred: null,
    notes: "",
  };
  return saveDocument(userId, { kind: "experiment", projectId, content });
}

export async function rateExperiment(
  userId: string,
  input: {
    id: string;
    head: number;
    preferred: string | null;
    notes: string;
    projectId: string | null;
  },
): Promise<StudioResult<"experiment">> {
  const found = await readDocument(userId, "experiment", input.id);
  if (!found.ok) return found;
  return saveDocument(userId, {
    kind: "experiment",
    id: input.id,
    head: input.head,
    projectId: input.projectId,
    content: { ...found.document.content, preferred: input.preferred, notes: input.notes },
  });
}
