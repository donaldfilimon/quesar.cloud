import { useState } from "react";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { when } from "@/components/console/format";
import { Textarea } from "@/components/ui/textarea";
import { rateLab, runLab, type StudioDocument } from "@/lib/studio";
import type { ExperimentDocument } from "@/lib/studio/documents";
import { Field, StudioFrame } from "./studio-frame";
import { useStudioEditor, type StudioIndex } from "./use-studio";

const BLANK: ExperimentDocument = {
  title: "",
  prompt: "",
  ranAt: "",
  runs: [],
  preferred: null,
  notes: "",
};
const MAX_AGENTS = 3;
type Result = { ok: true; document: StudioDocument<"experiment"> } | { ok: false; message: string };

/** One prompt, two or three of the owner's agents, replies side by side. */
export function LabPanel({ index }: { index: StudioIndex }) {
  const consent = useAiConsent();
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const agents = index.items?.filter((item) => item.kind === "agent") ?? [];
  const chosen = agentIds.filter((id) => agents.some((agent) => agent.id === id));
  const editor = useStudioEditor(
    "experiment",
    BLANK,
    index,
    async ({ saved, draft, projectId }) =>
      (saved
        ? await rateLab({
            data: {
              id: saved.id,
              head: saved.head,
              preferred: draft.preferred,
              notes: draft.notes,
              projectId,
            },
          })
        : await runLab({
            data: { prompt: draft.prompt, agentIds: chosen, projectId },
          })) as Result,
  );
  const { saved, draft, setDraft } = editor;
  return (
    <div className="grid gap-8">
      <AiConsentPanel consent={consent} busy={editor.busy} />
      <StudioFrame
        noun="experiment"
        empty="None yet. An experiment sends one prompt to two or three of your agents."
        index={index}
        editor={editor}
        createLabel="Run experiment"
        createBlocked={!consent.ready || chosen.length < 2 || !draft.prompt.trim()}
      >
        {saved ? (
          <Replies draft={draft} setDraft={setDraft} />
        ) : (
          <>
            <Field
              label="Prompt"
              hint="Sent to the model provider once per agent. Each reply is audited."
            >
              {(ids) => (
                <Textarea
                  {...ids}
                  className="min-h-32"
                  value={draft.prompt}
                  maxLength={8000}
                  required
                  onChange={(event) => setDraft({ ...draft, prompt: event.target.value })}
                />
              )}
            </Field>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm text-muted-foreground">Agents (choose 2 or 3)</legend>
              {agents.length < 2 ? (
                <p className="text-sm text-muted-foreground">
                  Create at least two agents first, in the agents tab.
                </p>
              ) : null}
              {agents.map((agent) => (
                <label key={agent.id} className="flex items-center gap-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="size-5 accent-primary"
                    checked={chosen.includes(agent.id)}
                    disabled={!chosen.includes(agent.id) && chosen.length >= MAX_AGENTS}
                    onChange={(event) =>
                      setAgentIds(
                        event.target.checked
                          ? [...chosen, agent.id]
                          : chosen.filter((id) => id !== agent.id),
                      )
                    }
                  />
                  {agent.title ?? "Cannot be decrypted"}
                </label>
              ))}
              <p className="text-xs text-muted-foreground">
                Only the instructions are compared: agents use no tools here.
              </p>
            </fieldset>
          </>
        )}
      </StudioFrame>
    </div>
  );
}

function Replies({
  draft,
  setDraft,
}: {
  draft: ExperimentDocument;
  setDraft: (draft: ExperimentDocument) => void;
}) {
  return (
    <>
      <div className="grid gap-1">
        <h2 className="text-sm text-muted-foreground">Prompt, run {when(draft.ranAt)}</h2>
        <p className="whitespace-pre-wrap break-words text-foreground">{draft.prompt}</p>
      </div>
      <fieldset className="grid gap-4">
        <legend className="mb-2 text-sm text-muted-foreground">Replies</legend>
        <div className="grid gap-4 xl:grid-cols-2">
          {draft.runs.map((run) => (
            <article
              key={run.agentId}
              className="grid min-w-0 content-start gap-3 rounded-lg border border-border p-4"
            >
              <h3 className="font-medium text-foreground">{run.agentTitle}</h3>
              <p className="text-xs text-muted-foreground">
                {run.ok ? `${run.model} · ` : ""}
                {(run.elapsedMs / 1000).toFixed(1)} s, including the audit
              </p>
              {run.ok ? (
                <>
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                    {run.reply}
                  </p>
                  <label className="flex items-center gap-3 text-sm text-foreground">
                    <input
                      type="radio"
                      name="preferred"
                      className="size-5 accent-primary"
                      checked={draft.preferred === run.agentId}
                      onChange={() => setDraft({ ...draft, preferred: run.agentId })}
                    />
                    Prefer this reply
                  </label>
                </>
              ) : (
                <p className="text-sm text-warning">No reply: {run.message}</p>
              )}
            </article>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm text-foreground">
          <input
            type="radio"
            name="preferred"
            className="size-5 accent-primary"
            checked={draft.preferred === null}
            onChange={() => setDraft({ ...draft, preferred: null })}
          />
          No preference
        </label>
      </fieldset>
      <Field label="Notes" hint="One run per agent is an impression, not a benchmark.">
        {(ids) => (
          <Textarea
            {...ids}
            value={draft.notes}
            maxLength={4000}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        )}
      </Field>
    </>
  );
}
