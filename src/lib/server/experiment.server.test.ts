import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { runChat } from "@/lib/console.server";
import { rateExperiment, runExperiment } from "./experiment.server";
import { listDocuments, saveDocument } from "./studio.server";

vi.mock("@/lib/console.server", async (original) => ({
  ...(await original<object>()),
  runChat: vi.fn(),
}));

const failure = { ok: false as const, reason: "provider_error" as const, message: "No reply." };
beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  vi.mocked(runChat).mockReset();
  vi.mocked(runChat).mockImplementation(async (_user, _input, options) =>
    options?.instructions === "fail"
      ? failure
      : ({
          ok: true,
          text: `reply to ${options?.instructions}`,
          provider: "xai",
          model: "m",
          audit: { id: randomUUID(), createdAt: "", expiresAt: "" },
        } as never),
  );
});

async function agent(userId: string, instructions: string) {
  const content = { title: instructions, description: "", instructions, tools: [] };
  const saved = await saveDocument(userId, { kind: "agent", content });
  if (!saved.ok) throw new Error(saved.message);
  return saved.document.id;
}

it("records each agent's reply and failure, and lets only the preference change", async () => {
  const owner = randomUUID();
  const [a, b] = [await agent(owner, "short"), await agent(owner, "fail")];
  const result = await runExperiment(owner, { prompt: "Why?", agentIds: [a, b] });
  if (!result.ok) throw new Error(result.message);
  const { id, head, content } = result.document;
  expect(content).toMatchObject({
    prompt: "Why?",
    runs: [
      { agentId: a, ok: true, reply: "reply to short" },
      { agentId: b, ok: false, message: "No reply." },
    ],
  });
  const vote = { id, head, notes: "clear", projectId: null };
  expect(await rateExperiment(owner, { ...vote, preferred: b })).toMatchObject({
    ok: false,
    reason: "invalid",
  });
  expect(await rateExperiment(owner, { ...vote, preferred: a })).toMatchObject({
    document: { content: { ...content, preferred: a, notes: "clear" } },
  });
  expect(await rateExperiment(randomUUID(), { ...vote, preferred: a })).toMatchObject({
    reason: "not_found",
  });
});

it("saves nothing when refused, and never runs another user's agent", async () => {
  const owner = randomUUID();
  const mine = [await agent(owner, "fail"), await agent(owner, "fail")];
  expect(await runExperiment(owner, { prompt: "x", agentIds: mine })).toEqual(failure);
  expect(await listDocuments(owner, "experiment")).toEqual({ ok: true, documents: [] });
  vi.mocked(runChat).mockClear();
  const foreign = [mine[0], await agent(randomUUID(), "theirs")];
  expect(await runExperiment(owner, { prompt: "x", agentIds: foreign })).toMatchObject({
    reason: "not_found",
  });
  expect(
    await runExperiment(owner, { prompt: "x", agentIds: [mine[0], mine[0]] }),
  ).toMatchObject({ reason: "invalid" });
  expect(runChat).not.toHaveBeenCalled();
});
