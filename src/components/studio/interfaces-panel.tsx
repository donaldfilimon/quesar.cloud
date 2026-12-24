import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/app/states";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { unexpected } from "@/components/console/format";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { draftInterface, readInterfaceData, type InterfaceData } from "@/lib/studio";
import { ACTIONS, FEED_SOURCES, METRIC_SOURCES } from "@/lib/studio/registry";
import type { InterfaceDocument, InterfaceNode } from "@/lib/studio/documents";
import { InterfaceView } from "./interface-view";
import { STARTER } from "./interface-starter";
import { StudioField, StudioFrame } from "./studio-frame";
import { useStudioEditor, type StudioIndex } from "./use-studio";

const summary = (node: InterfaceNode) =>
  "text" in node
    ? `${node.type}: ${node.text.slice(0, 60)}`
    : "source" in node
      ? `${node.type}: ${{ ...METRIC_SOURCES, ...FEED_SOURCES }[node.source]}`
      : node.type === "action"
        ? `action: ${ACTIONS[node.action].label}`
        : node.type === "list"
          ? `list: ${node.items.length} items`
          : `${node.type}: ${node.children.length} components`;

function Blocks({
  document,
  disabled,
  onChange,
}: {
  document: InterfaceDocument;
  disabled: boolean;
  onChange: (next: InterfaceDocument) => void;
}) {
  const { root } = document;
  const swap = (from: number, to: number) => {
    const next = [...root];
    [next[from], next[to]] = [next[to], next[from]];
    onChange({ ...document, root: next });
  };
  return (
    <FieldSet className="min-w-0 gap-2">
      <FieldLegend variant="label">Components</FieldLegend>
      <ol className="flex flex-col divide-y rounded-lg border" aria-label="Components">
        {root.map((node, index) => (
          <li key={index} className="flex items-center gap-0.5 py-1 pr-1 pl-3">
            <span className="min-w-0 flex-1 truncate text-sm">{summary(node)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move component ${index + 1} up`}
              disabled={disabled || index === 0}
              onClick={() => swap(index, index - 1)}
            >
              <ArrowUpIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move component ${index + 1} down`}
              disabled={disabled || index === root.length - 1}
              onClick={() => swap(index, index + 1)}
            >
              <ArrowDownIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove component ${index + 1}`}
              disabled={disabled || root.length === 1}
              onClick={() => onChange({ ...document, root: root.filter((_, at) => at !== index) })}
            >
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
    </FieldSet>
  );
}

export function InterfacesPanel({ index }: { index: StudioIndex }) {
  const editor = useStudioEditor("interface", STARTER, index);
  const consent = useAiConsent();
  const { saved, draft, setDraft, dirty, busy } = editor;
  const [request, setRequest] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<{ key: string; data: InterfaceData } | null>(null);
  const key = saved ? `${saved.id}:${saved.head}` : "";

  useEffect(() => {
    if (!saved) return;
    let live = true;
    readInterfaceData({ data: { id: saved.id } }).then(
      (result) => {
        if (!live) return;
        if (result.ok) setLoaded({ key, data: result.data });
        else setError(result.message);
      },
      (cause: unknown) => {
        if (live) setError(unexpected("This interface's data could not be loaded.", cause));
      },
    );
    return () => {
      live = false;
    };
  }, [saved, key]);

  async function propose() {
    setDrafting(true);
    setError("");
    try {
      const result = await draftInterface({ data: { request, current: draft } });
      if (result.ok) {
        setDraft(result.document);
        setRequest("");
      } else setError(result.message);
    } catch (cause) {
      setError(unexpected("The interface could not be drafted right now.", cause));
    } finally {
      setDrafting(false);
    }
  }

  return (
    <StudioFrame
      noun="interface"
      empty="None yet. Start from the overview on this page, or describe one."
      index={index}
      editor={editor}
    >
      <InterfaceView
        document={draft}
        data={!dirty && loaded?.key === key && saved ? loaded.data : null}
      />
      <AiConsentPanel consent={consent} busy={drafting} />
      <Card>
        <CardContent className="flex flex-col gap-4">
          <StudioField
            label="Describe a change"
            hint="A model drafts it from a fixed set of components. The draft is checked and previewed here, and is not saved as an interface until you save it. The request and reply are kept in the sealed audit."
          >
            {(ids) => (
              <Textarea
                {...ids}
                value={request}
                maxLength={2000}
                disabled={!consent.ready || drafting}
                placeholder="Add my recent notes and a link to the docs"
                onChange={(event) => setRequest(event.target.value)}
              />
            )}
          </StudioField>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            disabled={!consent.ready || drafting || busy || !request.trim()}
            onClick={() => void propose()}
          >
            {drafting ? <Spinner data-icon="inline-start" /> : null}
            {drafting ? "Drafting…" : "Draft with the model"}
          </Button>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
        </CardContent>
      </Card>
      <StudioField label="Title">
        {(ids) => (
          <Input
            {...ids}
            value={draft.title}
            maxLength={120}
            required
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        )}
      </StudioField>
      <Blocks document={draft} disabled={busy || drafting} onChange={setDraft} />
    </StudioFrame>
  );
}
