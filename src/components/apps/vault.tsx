import { useHydrated } from "@/framework/router";
import { useEffect, useMemo, useState } from "react";
import { NotebookPenIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { readStore, writeStore } from "@/lib/local-store";

type Note = { id: string; title: string; body: string; updated: number };

const KEY = "mlai-vault-notes";

export function VaultApp() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  // Notes live in localStorage, which the server can't read: the server render
  // and the hydration pass show the empty list, then the first client render
  // after hydration loads the stored notes (once, adjusted during render).
  const hydrated = useHydrated();
  const [loaded, setLoaded] = useState(false);
  if (hydrated && !loaded) {
    setLoaded(true);
    const stored = readStore<Note[]>(KEY, []);
    setNotes(stored);
    const first = stored[0];
    if (first) {
      setActive(first.id);
      setTitle(first.title);
      setBody(first.body);
    }
  }

  useEffect(() => {
    // Never write before the stored notes are loaded, or the empty initial list
    // would overwrite them.
    if (loaded) writeStore(KEY, notes);
  }, [loaded, notes]);

  const current = useMemo(() => notes.find((n) => n.id === active) ?? null, [notes, active]);

  function persist(nextTitle: string, nextBody: string) {
    if (!active) return;
    setNotes((rows) =>
      rows.map((row) =>
        row.id === active ? { ...row, title: nextTitle, body: nextBody, updated: Date.now() } : row,
      ),
    );
  }

  function createNote() {
    const note: Note = {
      id: crypto.randomUUID(),
      title: "Untitled",
      body: "",
      updated: Date.now(),
    };
    setNotes((rows) => [note, ...rows]);
    setActive(note.id);
    setTitle(note.title);
    setBody("");
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="border-b md:border-r md:border-b-0">
        <div className="flex items-center justify-between border-b py-2 pr-2 pl-4">
          <h3 className="text-base">Vault</h3>
          <Button type="button" size="sm" onClick={createNote}>
            <PlusIcon data-icon="inline-start" />
            New
          </Button>
        </div>
        {notes.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Empty. Notes stay in this browser.</p>
        ) : (
          <ul className="flex max-h-64 flex-col gap-0.5 overflow-y-auto p-2 md:max-h-[28rem]">
            {notes.map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  aria-current={note.id === active ? "true" : undefined}
                  onClick={() => {
                    setActive(note.id);
                    setTitle(note.title);
                    setBody(note.body);
                  }}
                  className={cn(
                    "block w-full rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted focus-visible:-outline-offset-2",
                    note.id === active && "bg-muted",
                  )}
                >
                  <span className="block truncate font-medium">{note.title || "Untitled"}</span>
                  <span className="block truncate text-muted-foreground">
                    {new Date(note.updated).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      {current ? (
        <FieldGroup className="p-4 sm:p-6">
          <Field>
            <FieldLabel htmlFor="vault-title">Title</FieldLabel>
            <Input
              id="vault-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                persist(event.target.value, body);
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="vault-body">Note</FieldLabel>
            <Textarea
              id="vault-body"
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                persist(title, event.target.value);
              }}
              className="min-h-64"
              placeholder="Note stored in this browser's localStorage."
            />
          </Field>
        </FieldGroup>
      ) : (
        <Empty className="min-h-64">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <NotebookPenIcon />
            </EmptyMedia>
            <EmptyTitle>Create a note to start the vault.</EmptyTitle>
            <EmptyDescription>Notes stay in this browser.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}
