import { useCallback, useEffect, useState } from "react";
import type { ChatSurface } from "@/lib/chat-surfaces";
import {
  deleteMyConversation,
  listMyConversations,
  readMyConversation,
  searchMyConversations,
  type ConversationRecord,
  type ConversationSummary,
} from "@/lib/conversations";
import { staticSite } from "@/lib/static-site";
import { unexpected } from "./format";

/** The conversation on screen. A new one has an id but no record until its first audited reply. */
export interface OpenConversation {
  id: string;
  record: ConversationRecord | null;
}

const blank = (): OpenConversation => ({ id: crypto.randomUUID(), record: null });

export function useConversations(
  surface: ChatSurface,
  /** False while nobody is signed in: there is nothing to load. */
  enabled = true,
) {
  const [current, setCurrent] = useState<OpenConversation>(blank);
  const [items, setItems] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<{
    conversations: ConversationSummary[];
    complete: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // State is set only from the settled promise, so the mount effect never sets it synchronously.
  const refresh = useCallback(async () => {
    if (staticSite || !enabled) return;
    try {
      const result = await listMyConversations({ data: { surface } });
      if (result.ok) {
        setItems(result.conversations);
        setError("");
      } else setError(result.message);
    } catch (cause) {
      setError(unexpected("Your conversations could not be loaded right now.", cause));
    }
  }, [surface, enabled]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request settles
    void refresh();
  }, [refresh]);

  const startNew = useCallback(() => setCurrent(blank()), []);

  async function run(fallback: string, action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(unexpected(fallback, cause));
    } finally {
      setBusy(false);
    }
  }

  const read = async (id: string) => {
    const result = await readMyConversation({ data: { id } });
    if (result.ok) return result.conversation;
    if (result.reason === "not_found") await refresh();
    setError(result.message);
    return null;
  };

  return {
    current,
    items,
    matches,
    error,
    busy,
    refresh,
    startNew,
    clearSearch: () => setMatches(null),
    search: (query: string) =>
      run("Your conversations could not be searched right now.", async () => {
        const result = await searchMyConversations({ data: { surface, query } });
        if (result.ok) setMatches(result);
        else setError(result.message);
      }),
    open: (id: string, onOpen?: (record: ConversationRecord) => void) =>
      run("That conversation could not be opened right now.", async () => {
        const record = await read(id);
        if (!record) return;
        setCurrent({ id, record });
        onOpen?.(record);
      }),
    exportCopy: (id: string, onRead: (record: ConversationRecord) => void) =>
      run("That conversation could not be exported right now.", async () => {
        const record = await read(id);
        if (record) onRead(record);
      }),
    remove: (id: string) =>
      run("That conversation could not be deleted right now.", async () => {
        const result = await deleteMyConversation({ data: { id } });
        if (id === current.id) startNew();
        setMatches(null);
        await refresh();
        if (!result.ok) setError(result.message);
      }),
  };
}

export type ConversationsState = ReturnType<typeof useConversations>;
