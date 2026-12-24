import { useCallback, useEffect, useState } from "react";
import { unexpected } from "@/components/console/format";
import { Button } from "@/components/ui/button";
import {
  fileMyConversation,
  listMyConversations,
  type ConversationSummary,
} from "@/lib/conversations";
import { Field, nativeSelect } from "./studio-frame";

const PLACE = {
  desk: "desk",
  console: "console",
  persona: "Abbey bot",
  agent: "agents tab",
} as const;
const title = (item: ConversationSummary) => item.title ?? "Cannot be decrypted";

/** The conversations filed under one saved project. Changes apply at once, without a save. */
export function ProjectConversations({ projectId }: { projectId: string }) {
  const [members, setMembers] = useState<ConversationSummary[] | null>(null);
  const [recent, setRecent] = useState<ConversationSummary[]>([]);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [mine, all] = await Promise.all([
      listMyConversations({ data: { projectId } }),
      listMyConversations({ data: {} }),
    ]);
    if (!mine.ok) return setError(mine.message);
    if (!all.ok) return setError(all.message);
    setMembers(mine.conversations);
    setRecent(all.conversations);
  }, [projectId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the requests settle
    refresh().catch((cause: unknown) =>
      setError(unexpected("This project's conversations could not be loaded right now.", cause)),
    );
  }, [refresh]);

  async function file(id: string, target: string | null) {
    setBusy(true);
    setError("");
    try {
      const result = await fileMyConversation({ data: { id, projectId: target } });
      setChoice("");
      await refresh();
      if (!result.ok) setError(result.message);
    } catch (cause) {
      setError(unexpected("That conversation could not be moved right now.", cause));
    } finally {
      setBusy(false);
    }
  }

  const available = recent.filter((item) => item.projectId !== projectId);
  return (
    <section aria-label="Project conversations" className="grid gap-3">
      <h3 className="text-sm font-medium text-foreground">Conversations</h3>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {members === null && !error ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : null}
      {members?.length === 0 ? (
        <p className="text-sm text-muted-foreground">None in this project yet.</p>
      ) : null}
      <ul className="grid gap-1">
        {members?.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm text-foreground"
          >
            <span className="min-w-0">
              <span className="block truncate">{title(item)}</span>
              <span className="text-xs text-muted-foreground">
                Open it from the {PLACE[item.surface]}
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label={`Remove ${title(item)} from this project`}
              onClick={() => void file(item.id, null)}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {available.length > 0 ? (
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field label="Add a recent conversation">
            {(ids) => (
              <select
                {...ids}
                className={nativeSelect}
                value={choice}
                onChange={(event) => setChoice(event.target.value)}
              >
                <option value="">Choose one</option>
                {available.map((item) => (
                  <option key={item.id} value={item.id}>
                    {title(item)}
                    {item.projectId ? " (moves from another project)" : ""}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !choice}
            onClick={() => void file(choice, projectId)}
          >
            Add to project
          </Button>
        </div>
      ) : null}
    </section>
  );
}
