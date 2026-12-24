"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Conversation, ConversationEmpty } from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Response } from "@/components/ai-elements/response";
import { Sources } from "@/components/ai-elements/sources";
import { Button } from "@/components/ui/button";
import type { CatalogHit } from "@/lib/catalog-search";
import {
  CHAT_CONTEXT_MESSAGES,
  type ChatSurface,
  type DeskId,
  type PersonaId,
} from "@/lib/chat-surfaces";
import { SaveReply } from "@/components/ai-elements/save-reply";
import { chatErrorText } from "@/lib/chat-client";
import type { ConversationMessage } from "@/lib/conversations";
import { day } from "@/components/console/format";
import { staticSite } from "@/lib/static-site";

type AuditPayload = { id: string; createdAt: string; expiresAt: string };
type CatalogPayload = { hits: CatalogHit[]; mode: "local" | "model"; desk?: DeskId };

function messageText(message: UIMessage) {
  return message.parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function catalogFromMessages(messages: UIMessage[]): CatalogHit[] {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    for (const part of message.parts) {
      if (part.type === "data-catalog" && part.data && typeof part.data === "object") {
        const data = part.data as CatalogPayload;
        if (Array.isArray(data.hits)) return data.hits;
      }
      if (part.type === "tool-searchCatalog" && "output" in part && part.output) {
        const output = part.output as { hits?: CatalogHit[] };
        if (Array.isArray(output.hits)) return output.hits;
      }
    }
  }
  return [];
}

function latestAudit(messages: UIMessage[]): AuditPayload | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    for (const part of messages[i].parts) {
      if (part.type === "data-audit" && part.data && typeof part.data === "object") {
        const data = part.data as AuditPayload;
        if (typeof data.id === "string" && typeof data.expiresAt === "string") return data;
      }
    }
  }
  return null;
}

export function StreamChat({
  surface,
  desk,
  persona,
  ready,
  disabledReason,
  hint,
  placeholder,
  empty,
  onAudited,
  maxLength = 16_000,
  agentId,
  conversationId,
  history,
}: {
  surface: ChatSurface;
  desk?: DeskId;
  persona?: PersonaId;
  ready: boolean;
  disabledReason?: string;
  hint?: string;
  placeholder?: string;
  empty?: string;
  onAudited?: (audit: AuditPayload) => void;
  maxLength?: number;
  /** The studio agent, for the `agent` surface. */
  agentId?: string;
  /** Saves each audited exchange to this conversation. Give the component a matching `key`. */
  conversationId?: string;
  /** A reopened conversation's messages; read once, on mount. */
  history?: ConversationMessage[];
}) {
  const [prompt, setPrompt] = useState("");
  const lastAudit = useRef<string | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages: all }) => ({
          body: {
            messages: all.slice(-CHAT_CONTEXT_MESSAGES),
            surface,
            ...(desk ? { desk } : {}),
            ...(persona ? { persona } : {}),
            ...(agentId ? { agentId } : {}),
            ...(conversationId ? { conversationId } : {}),
          },
        }),
      }),
    [surface, desk, persona, agentId, conversationId],
  );

  const { messages, sendMessage, setMessages, status, error, clearError, stop, regenerate } =
    useChat({
      transport,
      ...(conversationId ? { id: conversationId } : {}),
      messages: history?.map(({ id, role, text }): UIMessage => ({
        id,
        role,
        parts: [{ type: "text", text }],
      })),
    });

  const busy = status === "submitted" || status === "streaming";
  const hits = catalogFromMessages(messages);
  const audit = latestAudit(messages);

  useEffect(() => {
    if (!audit || audit.id === lastAudit.current) return;
    lastAudit.current = audit.id;
    onAudited?.(audit);
    if (surface === "console" || surface === "persona") {
      toast.success(
        `Reply stored as encrypted audit, with an assigned expiry of ${day(audit.expiresAt)}.`,
      );
    }
  }, [audit, onAudited, surface]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || !ready || busy || staticSite) return;
    clearError();
    setPrompt("");
    await sendMessage({ text });
  }

  if (staticSite) {
    return (
      <p className="text-sm text-muted-foreground">
        Live streaming chat runs on the server deployment. This static preview keeps the catalog
        explorer and orientation surfaces only.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <Conversation>
        {messages.length === 0 ? (
          <ConversationEmpty>
            {empty ?? "No turns yet. Ask a question grounded in the on-site catalog."}
          </ConversationEmpty>
        ) : (
          messages.map((message) => (
            <Message key={message.id} from={message.role === "user" ? "user" : "assistant"}>
              <MessageContent>
                <Response>{messageText(message)}</Response>
                {conversationId && message.role === "assistant" && !busy ? (
                  <SaveReply text={messageText(message)} conversationId={conversationId} />
                ) : null}
              </MessageContent>
            </Message>
          ))
        )}
      </Conversation>

      {busy ? (
        <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
          Writing and sealing the reply…
          <Button type="button" variant="outline" size="sm" onClick={() => void stop()}>
            Stop
          </Button>
        </div>
      ) : null}
      {messages.length > CHAT_CONTEXT_MESSAGES ? (
        <p className="text-xs text-muted-foreground">
          The model sees the latest {CHAT_CONTEXT_MESSAGES} messages of this conversation.
        </p>
      ) : null}
      {hits.length > 0 ? <Sources hits={hits} /> : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {chatErrorText(error.message)}{" "}
          <button
            type="button"
            className="underline disabled:opacity-50"
            disabled={!ready}
            onClick={() => void regenerate()}
          >
            Try again
          </button>
        </p>
      ) : null}
      {!ready && disabledReason ? (
        <p className="text-sm text-muted-foreground">{disabledReason}</p>
      ) : null}

      <PromptInput onSubmit={onSubmit}>
        <div className="flex items-start justify-between gap-3">
          <PromptInputTextarea
            label="Prompt"
            hint={hint ?? "A model reply is shown only after its encrypted audit record is stored."}
            value={prompt}
            maxLength={maxLength}
            disabled={!ready || busy}
            placeholder={placeholder}
            onChange={(event) => setPrompt(event.target.value)}
          />
          {messages.length > 0 && !conversationId ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Clear local conversation"
              onClick={() => {
                setMessages([]);
                lastAudit.current = null;
                clearError();
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>
        <PromptInputSubmit disabled={!ready || !prompt.trim()} busy={busy} />
      </PromptInput>
    </div>
  );
}
