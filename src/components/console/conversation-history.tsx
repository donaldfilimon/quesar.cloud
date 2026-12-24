import { useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { conversationMarkdown } from "@/lib/chat-client";
import type { ConversationRecord, ConversationSummary } from "@/lib/conversations";
import { cn } from "@/lib/utils";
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
    <section aria-label="Conversations" className="grid content-start gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-foreground">Conversations</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="New conversation"
          onClick={conversations.startNew}
        >
          <Plus className="size-4" aria-hidden />
          New
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-warning">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void conversations.refresh()}>
            Retry
          </button>
        </p>
      ) : null}
      {items === null && !error ? (
        <p className="text-sm text-muted-foreground">Loading conversations…</p>
      ) : null}
      {all && all.length > 0 ? (
        <form
          role="search"
          aria-label="Search conversations"
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void conversations.search(query);
          }}
        >
          <Input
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
          <Button type="submit" variant="outline" aria-label="Search" disabled={busy}>
            <Search className="size-4" aria-hidden />
          </Button>
        </form>
      ) : null}
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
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
        <ul className="grid max-h-96 gap-1 overflow-y-auto">
          {items.map((item) => (
            <li
              key={item.id}
              className={cn(
                "flex items-center gap-1 rounded-lg",
                item.id === current.id ? "bg-primary/15" : "hover:bg-muted",
              )}
            >
              <button
                type="button"
                className="min-w-0 flex-1 px-3 py-2 text-left"
                aria-current={item.id === current.id ? "true" : undefined}
                disabled={busy}
                onClick={() => void conversations.open(item.id, onOpen)}
              >
                <span className="block truncate text-sm text-foreground">{label(item)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {item.variant && variantName ? `${variantName(item.variant)} · ` : ""}
                  {item.exchanges} {item.exchanges === 1 ? "exchange" : "exchanges"} ·{" "}
                  {when(item.updatedAt)}
                </span>
              </button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
                <Download className="size-4" aria-hidden />
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${label(item)}`}
                    disabled={busy}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this conversation?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This deletes its {item.exchanges} sealed{" "}
                      {item.exchanges === 1 ? "audit" : "audits"} from your account and logs the
                      deletion. This site cannot restore them.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void conversations.remove(item.id)}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
