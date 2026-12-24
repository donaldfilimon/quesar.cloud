import { PlusIcon, Redo2Icon, Undo2Icon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { ErrorNote, LoadingRows } from "@/components/app/states";
import { when } from "@/components/console/format";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { ItemGroup } from "@/components/ui/item";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import type { DocumentKind } from "@/lib/studio/documents";
import { DeleteRecord, RecordRow } from "./record-row";
import type { StudioEditor, StudioIndex } from "./use-studio";

/** A `Field` that wires its label and hint to the control it wraps. */
export function StudioField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id, ...(hint ? { "aria-describedby": `${id}-hint` } : {}) })}
      {hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
    </Field>
  );
}

/** The list, version controls and save bar that every studio kind shares. */
export function StudioFrame<K extends DocumentKind>({
  noun,
  empty,
  index,
  editor,
  aside,
  createLabel = `Create ${noun}`,
  createBlocked = false,
  children,
}: {
  noun: string;
  empty: string;
  index: StudioIndex;
  editor: StudioEditor<K>;
  aside?: ReactNode;
  createLabel?: string;
  createBlocked?: boolean;
  children: ReactNode;
}) {
  const documents = index.items?.filter((item) => item.kind === editor.kind) ?? null;
  const projects = index.items?.filter((item) => item.kind === "project") ?? [];
  const { saved, busy, dirty } = editor;
  const mayLeave = () => !dirty || window.confirm("Discard your unsaved changes?");
  return (
    // On a phone the editor comes before `aside`; on wide screens both lists share one column.
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <section aria-label={`Your ${noun}s`} className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Your {noun}s</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={`New ${noun}`}
            onClick={() => mayLeave() && editor.startNew()}
          >
            <PlusIcon data-icon="inline-start" aria-hidden />
            New
          </Button>
        </div>
        {index.error ? (
          <ErrorNote onRetry={() => void index.refresh()}>{index.error}</ErrorNote>
        ) : null}
        {documents === null && !index.error ? <LoadingRows label="Loading…" rows={2} /> : null}
        {documents?.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : null}
        {documents && documents.length > 0 ? (
          <ItemGroup className="max-h-96 gap-0.5 overflow-y-auto has-data-[size=xs]:gap-0.5">
            {documents.map((item) => {
              const title = item.title ?? `This ${noun} cannot be decrypted`;
              return (
                <RecordRow
                  key={item.id}
                  title={title}
                  detail={when(item.updatedAt)}
                  current={item.id === saved?.id}
                  disabled={busy}
                  onOpen={() => {
                    if (mayLeave()) void editor.open(item.id);
                  }}
                >
                  <DeleteRecord
                    label={`Delete ${title}`}
                    disabled={busy}
                    title={`Delete this ${noun}?`}
                    description={
                      editor.kind === "project"
                        ? "The project is deleted. Its documents are kept, without a project."
                        : "All its versions are deleted. This site cannot restore them."
                    }
                    onDelete={() => void editor.remove(item.id)}
                  />
                </RecordRow>
              );
            })}
          </ItemGroup>
        ) : null}
      </section>
      <section
        aria-label={`${noun} editor`}
        className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void editor.save();
          }}
        >
          <div className="flex flex-wrap items-center gap-2 border-b pb-4">
            <Button type="submit" size="sm" disabled={busy || (saved ? !dirty : createBlocked)}>
              {saved ? "Save version" : createLabel}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={busy || dirty || !saved?.canUndo}
              onClick={() => void editor.step("undo")}
            >
              <Undo2Icon data-icon="inline-start" aria-hidden />
              Undo
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={busy || dirty || !saved?.canRedo}
              onClick={() => void editor.step("redo")}
            >
              <Redo2Icon data-icon="inline-start" aria-hidden />
              Redo
            </Button>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {busy ? <Spinner role="presentation" aria-hidden /> : null}
              <p role="status">
                {busy ? "Working…" : dirty ? "Unsaved changes" : saved ? "Saved" : ""}
              </p>
            </div>
          </div>
          {editor.error ? <ErrorNote>{editor.error}</ErrorNote> : null}
          {/* Disabled while a request runs: its result replaces the draft. */}
          <fieldset disabled={busy} className="min-w-0">
            <FieldGroup>
              {children}
              {editor.kind === "project" || projects.length === 0 ? null : (
                <StudioField label="Project">
                  {(ids) => (
                    <NativeSelect
                      {...ids}
                      className="w-full max-w-sm"
                      value={editor.projectId ?? ""}
                      onChange={(event) => editor.setProjectId(event.target.value || null)}
                    >
                      <NativeSelectOption value="">None</NativeSelectOption>
                      {projects.map((project) => (
                        <NativeSelectOption key={project.id} value={project.id}>
                          {project.title ?? "Cannot be decrypted"}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                </StudioField>
              )}
            </FieldGroup>
          </fieldset>
        </form>
      </section>
      {aside ? <aside className="min-w-0 lg:col-start-1">{aside}</aside> : null}
    </div>
  );
}
