import { Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { useId, type ReactNode } from "react";
import { when } from "@/components/console/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { DocumentKind } from "@/lib/studio/documents";
import { cn } from "@/lib/utils";
import type { StudioEditor, StudioIndex } from "./use-studio";

export const nativeSelect =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

export function Field({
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
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, ...(hint ? { "aria-describedby": `${id}-hint` } : {}) })}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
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
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="grid content-start gap-6">
        <section aria-label={`Your ${noun}s`} className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-foreground">Your {noun}s</h2>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              aria-label={`New ${noun}`}
              onClick={() => mayLeave() && editor.startNew()}
            >
              <Plus className="size-4" aria-hidden />
              New
            </Button>
          </div>
          {index.error ? (
            <p role="alert" className="text-sm text-warning">
              {index.error}{" "}
              <button type="button" className="underline" onClick={() => void index.refresh()}>
                Retry
              </button>
            </p>
          ) : null}
          {documents === null && !index.error ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : null}
          {documents?.length === 0 ? (
            <p className="text-sm text-muted-foreground">{empty}</p>
          ) : null}
          <ul className="grid max-h-96 gap-1 overflow-y-auto">
            {documents?.map((item) => {
              const title = item.title ?? `This ${noun} cannot be decrypted`;
              return (
                <li
                  key={item.id}
                  className={cn(
                    "flex items-center gap-1 rounded-lg",
                    item.id === saved?.id ? "bg-primary/15" : "hover:bg-muted",
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 px-3 py-2 text-left"
                    aria-current={item.id === saved?.id ? "true" : undefined}
                    disabled={busy}
                    onClick={() => {
                      if (mayLeave()) void editor.open(item.id);
                    }}
                  >
                    <span className="block truncate text-sm text-foreground">{title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {when(item.updatedAt)}
                    </span>
                  </button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${title}`}
                        disabled={busy}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this {noun}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          {editor.kind === "project"
                            ? "The project is deleted. Its documents are kept, without a project."
                            : "All its versions are deleted. This site cannot restore them."}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void editor.remove(item.id)}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </li>
              );
            })}
          </ul>
        </section>
        {aside}
      </aside>
      <section aria-label={`${noun} editor`} className="grid min-w-0 content-start gap-5">
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void editor.save();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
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
              <Undo2 className="size-4" aria-hidden />
              Undo
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={busy || dirty || !saved?.canRedo}
              onClick={() => void editor.step("redo")}
            >
              <Redo2 className="size-4" aria-hidden />
              Redo
            </Button>
            <p role="status" className="text-xs text-muted-foreground">
              {busy ? "Working…" : dirty ? "Unsaved changes" : saved ? "Saved" : ""}
            </p>
          </div>
          {editor.error ? (
            <p role="alert" className="text-sm text-destructive">
              {editor.error}
            </p>
          ) : null}
          {/* Disabled while a request runs: its result replaces the draft. */}
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            {children}
            {editor.kind === "project" || projects.length === 0 ? null : (
              <Field label="Project">
                {(ids) => (
                  <select
                    {...ids}
                    className={nativeSelect}
                    value={editor.projectId ?? ""}
                    onChange={(event) => editor.setProjectId(event.target.value || null)}
                  >
                    <option value="">None</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.title ?? "Cannot be decrypted"}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
          </fieldset>
        </form>
      </section>
    </div>
  );
}
