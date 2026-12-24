import { DownloadIcon } from "lucide-react";
import { downloadText } from "@/components/console/format";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ArtifactDocument } from "@/lib/studio/documents";
import { StudioField, StudioFrame } from "./studio-frame";
import { useStudioEditor, type StudioIndex } from "./use-studio";

const BLANK: ArtifactDocument = { title: "", format: "markdown", body: "" };
const FORMATS = {
  markdown: { label: "Markdown", extension: "md", mime: "text/markdown" },
  text: { label: "Plain text", extension: "txt", mime: "text/plain" },
  json: { label: "JSON", extension: "json", mime: "application/json" },
  csv: { label: "CSV", extension: "csv", mime: "text/csv" },
} as const;

const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "artifact";

export function ArtifactsPanel({ index }: { index: StudioIndex }) {
  const editor = useStudioEditor("artifact", BLANK, index);
  const { draft, setDraft } = editor;
  const format = FORMATS[draft.format];
  return (
    <StudioFrame
      noun="artifact"
      empty="None yet. Write one here, or save a chat reply as an artifact."
      index={index}
      editor={editor}
    >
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
      <StudioField label="Format">
        {(ids) => (
          <NativeSelect
            {...ids}
            className="w-full max-w-sm"
            value={draft.format}
            onChange={(event) =>
              setDraft({ ...draft, format: event.target.value as ArtifactDocument["format"] })
            }
          >
            {Object.entries(FORMATS).map(([id, { label }]) => (
              <NativeSelectOption key={id} value={id}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </StudioField>
      <StudioField
        label="Body"
        hint={draft.conversationId ? "Saved from a conversation, then editable here." : undefined}
      >
        {(ids) => (
          <Textarea
            {...ids}
            className="min-h-80 font-mono text-sm"
            value={draft.body}
            maxLength={40_000}
            required
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
          />
        )}
      </StudioField>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!draft.body}
          onClick={() =>
            downloadText(`${slug(draft.title)}.${format.extension}`, draft.body, format.mime)
          }
        >
          <DownloadIcon data-icon="inline-start" aria-hidden />
          Download
        </Button>
      </div>
    </StudioFrame>
  );
}
