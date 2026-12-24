import { Link } from "@/framework/router";
import { formatDistanceToNow } from "date-fns";
import { CopyIcon, InfoIcon, NotebookPenIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Confirm } from "@/components/app/confirm";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import { StatusBadge } from "@/components/site/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { architectureNodes } from "@/lib/mlai/categories/architecture";
import { addNote, deleteNote, listNotes } from "@/lib/workspace";

/** Field notes on architecture nodes: the console's original behaviour, unchanged. */

type Note = {
  id: number;
  node_id: string;
  body: string;
  created_at: string;
};

function noteWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatDistanceToNow(date, { addSuffix: true });
}

export function NotesPanel({ initialNode }: { initialNode?: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [nodeId, setNodeId] = useState(initialNode ?? architectureNodes[1]?.id ?? "quesar");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("loading");
  const [filter, setFilter] = useState<string>(initialNode ?? "all");

  const node = useMemo(
    () => architectureNodes.find((item) => item.id === nodeId) ?? architectureNodes[1],
    [nodeId],
  );

  // Follow a changed `initialNode` prop (adjusted during render; the initial
  // values above already cover the first render).
  const [prevInitialNode, setPrevInitialNode] = useState(initialNode);
  if (initialNode !== prevInitialNode) {
    setPrevInitialNode(initialNode);
    if (initialNode) {
      setNodeId(initialNode);
      setFilter(initialNode);
    }
  }

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  function refresh(): Promise<void> {
    return listNotes().then(
      (rows) => {
        setNotes(rows);
        setStatus("idle");
      },
      () => {
        setStatus("error");
      },
    );
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("saving");
    try {
      await addNote({ data: { nodeId, body } });
      setBody("");
      setFilter(nodeId);
      await refresh();
      toast.success("Note saved to your account.");
    } catch {
      setStatus("error");
      toast.error("Could not save. Sign in again if the session expired.");
    }
  }

  async function onDelete(id: number) {
    const previous = notes;
    setNotes((rows) => rows.filter((note) => note.id !== id));
    try {
      await deleteNote({ data: id });
      toast.success("Note deleted.");
    } catch {
      setNotes(previous);
      toast.error("Could not delete that note.");
    }
  }

  const needle = query.trim().toLowerCase();
  const visible = notes.filter((note) => {
    if (filter !== "all" && note.node_id !== filter) return false;
    if (!needle) return true;
    const named = architectureNodes.find((item) => item.id === note.node_id)?.name ?? note.node_id;
    return `${named} ${note.body}`.toLowerCase().includes(needle);
  });

  return (
    <div className="flex flex-col gap-10">
      {initialNode ? (
        <Alert role="note">
          <InfoIcon />
          <AlertDescription>
            From architecture: this form is attached to {node?.name}. Current versus not claimed is
            listed beside it.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={onSubmit}>
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>New field note</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="note-node">Architecture node</FieldLabel>
                  <Select value={nodeId} onValueChange={setNodeId}>
                    <SelectTrigger id="note-node" className="w-full" aria-label="Architecture node">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {architectureNodes.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="note-body">Note</FieldLabel>
                  <Textarea
                    id="note-body"
                    className="min-h-32"
                    required
                    maxLength={2000}
                    value={body}
                    onChange={(event) => {
                      setBody(event.target.value);
                      if (status === "error") setStatus("idle");
                    }}
                    placeholder={`What is current on ${node?.name}, and what is not claimed?`}
                  />
                  <FieldDescription className="tabular-nums">{body.length}/2000</FieldDescription>
                </Field>
                {status === "error" ? (
                  <ErrorNote onRetry={() => void refresh()}>Could not reach your notes.</ErrorNote>
                ) : null}
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end">
              <Button type="submit" disabled={status === "saving" || body.trim().length === 0}>
                {status === "saving" ? <Spinner data-icon="inline-start" /> : null}
                {status === "saving" ? "Saving…" : "Save note"}
              </Button>
            </CardFooter>
          </Card>
        </form>

        {node ? (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{node.name}</h2>
              </CardTitle>
              <CardAction>
                <StatusBadge status={node.status} />
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <p className="text-muted-foreground">{node.detail}</p>
              <NodeFacts title="Current" items={node.implemented} />
              <NodeFacts title="Not claimed" items={node.notClaimed} />
            </CardContent>
            <CardFooter>
              <Button asChild variant="outline" size="sm">
                <Link to="/architecture" search={{ node: node.id }}>
                  Open in architecture
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ) : null}
      </div>

      <section aria-labelledby="notes-list-title" className="flex flex-col gap-4">
        <h2 id="notes-list-title" className="text-lg">
          Your field notes
        </h2>
        <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <Select
            value={filter}
            onValueChange={(value) => {
              setFilter(value);
              if (value !== "all") setNodeId(value);
            }}
          >
            <SelectTrigger aria-label="Filter notes by node" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All nodes ({notes.length})</SelectItem>
                {architectureNodes.map((item) => {
                  const count = notes.filter((note) => note.node_id === item.id).length;
                  return (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                      {count ? ` (${count})` : ""}
                    </SelectItem>
                  );
                })}
              </SelectGroup>
            </SelectContent>
          </Select>
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your notes"
              aria-label="Search notes"
            />
          </InputGroup>
        </div>

        {status === "loading" ? <LoadingRows label="Loading your notes…" /> : null}
        {visible.length === 0 && status !== "loading" ? (
          notes.length === 0 ? (
            <EmptyNote icon={NotebookPenIcon} title="No notes yet.">
              Inspect the architecture, then write what you observed on this node.
            </EmptyNote>
          ) : (
            <EmptyNote icon={SearchIcon} title="No notes match that filter." />
          )
        ) : null}
        {visible.length > 0 ? (
          <ul className="flex flex-col divide-y border-y">
            {visible.map((note) => (
              <li key={note.id} className="flex flex-col gap-2 py-4">
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">
                    {architectureNodes.find((item) => item.id === note.node_id)?.name ??
                      note.node_id}
                  </Badge>
                  <span className="flex-1 text-sm text-muted-foreground">
                    {noteWhen(note.created_at)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Copy"
                    onClick={() => {
                      void navigator.clipboard.writeText(note.body).then(
                        () => toast.success("Copied."),
                        () => toast.error("Could not copy."),
                      );
                    }}
                  >
                    <CopyIcon aria-hidden />
                  </Button>
                  <Confirm
                    title="Delete this note?"
                    description="The note is removed from your account. This site cannot restore it."
                    onConfirm={() => void onDelete(note.id)}
                  >
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete">
                      <Trash2Icon aria-hidden />
                    </Button>
                  </Confirm>
                </div>
                <p className="max-w-[72ch] break-words whitespace-pre-wrap">{note.body}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

function NodeFacts({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm">{title}</h3>
      <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
