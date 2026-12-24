import { useId, useState } from "react";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { when } from "@/components/console/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { rateLab, runLab, type StudioDocument } from "@/lib/studio";
import type { ExperimentDocument } from "@/lib/studio/documents";
import { CheckboxList } from "./checkbox-list";
import { StudioField, StudioFrame } from "./studio-frame";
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
/** The radio value for `preferred: null`; agent ids are UUIDs. */
const NONE = "none";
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
    <div className="flex flex-col gap-8">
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
            <StudioField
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
            </StudioField>
            <CheckboxList
              legend="Agents (choose 2 or 3)"
              hint="Only the instructions are compared: agents use no tools here."
              options={agents.map((agent) => ({
                id: agent.id,
                label: agent.title ?? "Cannot be decrypted",
              }))}
              chosen={chosen}
              max={MAX_AGENTS}
              onChange={setAgentIds}
            >
              {agents.length < 2 ? (
                <FieldDescription>
                  Create at least two agents first, in the agents tab.
                </FieldDescription>
              ) : null}
            </CheckboxList>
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
  const base = useId();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">Prompt, run {when(draft.ranAt)}</h2>
        <p className="max-w-[75ch] text-sm break-words whitespace-pre-wrap">{draft.prompt}</p>
      </div>
      <FieldSet>
        <FieldLegend variant="label">Replies</FieldLegend>
        <RadioGroup
          value={draft.preferred ?? NONE}
          onValueChange={(value) =>
            setDraft({ ...draft, preferred: value === NONE ? null : value })
          }
          className="gap-4"
        >
          <div className="grid gap-4 xl:grid-cols-2">
            {draft.runs.map((run) => (
              <Card key={run.agentId} role="article" className="min-w-0">
                <CardHeader>
                  <CardTitle>
                    <h3>{run.agentTitle}</h3>
                  </CardTitle>
                  <CardDescription className="break-words">
                    {run.ok ? `${run.model}, ` : ""}
                    {(run.elapsedMs / 1000).toFixed(1)} s, including the audit
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  {run.ok ? (
                    <p className="break-words whitespace-pre-wrap">{run.reply}</p>
                  ) : (
                    <p className="text-warning">No reply: {run.message}</p>
                  )}
                </CardContent>
                {run.ok ? (
                  <CardFooter>
                    <Field orientation="horizontal">
                      <RadioGroupItem value={run.agentId} id={`${base}-${run.agentId}`} />
                      <FieldLabel htmlFor={`${base}-${run.agentId}`} className="font-normal">
                        Prefer this reply
                      </FieldLabel>
                    </Field>
                  </CardFooter>
                ) : null}
              </Card>
            ))}
          </div>
          <Field orientation="horizontal">
            <RadioGroupItem value={NONE} id={`${base}-none`} />
            <FieldLabel htmlFor={`${base}-none`} className="font-normal">
              No preference
            </FieldLabel>
          </Field>
        </RadioGroup>
      </FieldSet>
      <StudioField label="Notes" hint="One run per agent is an impression, not a benchmark.">
        {(ids) => (
          <Textarea
            {...ids}
            value={draft.notes}
            maxLength={4000}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        )}
      </StudioField>
    </>
  );
}
