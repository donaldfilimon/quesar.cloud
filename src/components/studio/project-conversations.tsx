import { useCallback, useEffect, useState } from "react";
import { ErrorNote } from "@/components/app/states";
import { unexpected } from "@/components/console/format";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  fileMyConversation,
  listMyConversations,
  type ConversationSummary,
} from "@/lib/conversations";
import { StudioField } from "./studio-frame";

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
    <section aria-label="Project conversations" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Conversations</h3>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {members === null && !error ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading…
        </p>
      ) : null}
      {members?.length === 0 ? (
        <p className="text-sm text-muted-foreground">None in this project yet.</p>
      ) : null}
      {members && members.length > 0 ? (
        <ItemGroup className="gap-2">
          {members.map((item) => (
            <Item key={item.id} role="listitem" size="xs" variant="outline" className="flex-nowrap">
              <ItemContent className="min-w-0">
                <ItemTitle className="block w-full truncate">{title(item)}</ItemTitle>
                <ItemDescription>Open it from the {PLACE[item.surface]}</ItemDescription>
              </ItemContent>
              <ItemActions>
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
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : null}
      {available.length > 0 ? (
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <StudioField label="Add a recent conversation">
            {(ids) => (
              <NativeSelect
                {...ids}
                className="w-full"
                value={choice}
                onChange={(event) => setChoice(event.target.value)}
              >
                <NativeSelectOption value="">Choose one</NativeSelectOption>
                {available.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>
                    {title(item)}
                    {item.projectId ? " (moves from another project)" : ""}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </StudioField>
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
