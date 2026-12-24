import { useState } from "react";
import { DownloadIcon, PlusIcon, SearchIcon } from "lucide-react";
import { ErrorNote, LoadingRows } from "@/components/app/states";
import { DeleteRecord, RecordRow } from "@/components/studio/record-row";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ItemGroup } from "@/components/ui/item";
import { conversationMarkdown } from "@/lib/chat-client";
import type { ConversationRecord, ConversationSummary } from "@/lib/conversations";
import { downloadText, when } from "./format";
import type { ConversationsState } from "./use-conversations";

const label = (item: ConversationSummary) => item.title ?? "Conversation that cannot be decrypted";

/** The signed-in user's saved conversations: reopen, export or delete. */
export function ConversationHistory({
  conversations,
  variantName,
  onOpen,
}: {
  conversations: ConversationsState;
  /** Names a desk or persona in the list. */
  variantName?: (variant: string) => string;
  onOpen?: (record: ConversationRecord) => void;
}) {
  const { items: all, matches, current, error, busy } = conversations;
  const [query, setQuery] = useState("");
  const items = matches ? matches.conversations : all;
  return (
    <section aria-label="Conversations" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">Conversations</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="New conversation"
          onClick={conversations.startNew}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          New
        </Button>
      </div>
      {error ? <ErrorNote onRetry={() => void conversations.refresh()}>{error}</ErrorNote> : null}
      {items === null && !error ? <LoadingRows label="Loading conversations…" rows={2} /> : null}
      {all && all.length > 0 ? (
        <form
          role="search"
          aria-label="Search conversations"
          onSubmit={(event) => {
            event.preventDefault();
            void conversations.search(query);
          }}
        >
          <InputGroup>
            <InputGroupInput
              type="search"
              aria-label="Search your conversations"
              placeholder="Search text"
              minLength={2}
              maxLength={200}
              required
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                conversations.clearSearch();
              }}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton type="submit" size="icon-xs" aria-label="Search" disabled={busy}>
                <SearchIcon aria-hidden />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {matches
          ? `${items?.length || "No"} matching ${items?.length === 1 ? "conversation" : "conversations"}.${
              matches.complete ? "" : " Only the most recent messages were searched."
            }`
          : ""}
      </p>
      {all?.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          None yet. A model reply saves its conversation here; catalog-only answers are not saved.
        </p>
      ) : null}
      {items && items.length > 0 ? (
        <ItemGroup className="max-h-96 gap-0.5 overflow-y-auto has-data-[size=xs]:gap-0.5">
          {items.map((item) => (
            <RecordRow
              key={item.id}
              title={label(item)}
              current={item.id === current.id}
              disabled={busy}
              onOpen={() => void conversations.open(item.id, onOpen)}
              detail={
                <>
                  {item.variant && variantName ? `${variantName(item.variant)}, ` : ""}
                  {item.exchanges} {item.exchanges === 1 ? "exchange" : "exchanges"},{" "}
                  {when(item.updatedAt)}
                </>
              }
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Export ${label(item)}`}
                disabled={busy}
                onClick={() =>
                  void conversations.exportCopy(item.id, (record) =>
                    downloadText(
                      `quesar-conversation-${item.id}.md`,
                      conversationMarkdown(label(item), record.messages),
                      "text/markdown",
                    ),
                  )
                }
              >
                <DownloadIcon aria-hidden />
              </Button>
              <DeleteRecord
                label={`Delete ${label(item)}`}
                disabled={busy}
                title="Delete this conversation?"
                description={
                  <>
                    This deletes its {item.exchanges} sealed{" "}
                    {item.exchanges === 1 ? "audit" : "audits"} from your account and logs the
                    deletion. This site cannot restore them.
                  </>
                }
                onDelete={() => void conversations.remove(item.id)}
              />
            </RecordRow>
          ))}
        </ItemGroup>
      ) : null}
    </section>
  );
}
