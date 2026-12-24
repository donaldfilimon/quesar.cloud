"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { InfoIcon, MessagesSquareIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Sources } from "@/components/ai-elements/sources";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { InputGroupButton } from "@/components/ui/input-group";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { Message, MessageContent, MessageFooter } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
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
      <Alert role="note">
        <InfoIcon />
        <AlertDescription>
          Live streaming chat runs on the server deployment. This static preview keeps the catalog
          explorer and orientation surfaces only.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {messages.length === 0 ? (
        <Empty className="min-h-48 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessagesSquareIcon />
            </EmptyMedia>
            <EmptyDescription>
              {empty ?? "No turns yet. Ask a question grounded in the on-site catalog."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <MessageScrollerProvider autoScroll defaultScrollPosition="end">
          <MessageScroller className="h-auto max-h-[min(36rem,60svh)]">
            <MessageScrollerViewport aria-label="Messages">
              <MessageScrollerContent className="pb-6">
                {messages.map((message) => {
                  const mine = message.role === "user";
                  const text = messageText(message);
                  return (
                    <MessageScrollerItem
                      key={message.id}
                      messageId={message.id}
                      scrollAnchor={mine}
                    >
                      <Message align={mine ? "end" : "start"}>
                        <MessageContent>
                          <span className="sr-only">{mine ? "You" : "Assistant"}</span>
                          {text ? (
                            <Bubble
                              variant={mine ? "muted" : "ghost"}
                              align={mine ? "end" : "start"}
                            >
                              <BubbleContent className="whitespace-pre-wrap">{text}</BubbleContent>
                            </Bubble>
                          ) : null}
                          {conversationId && !mine && !busy ? (
                            <MessageFooter>
                              <SaveReply text={text} conversationId={conversationId} />
                            </MessageFooter>
                          ) : null}
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  );
                })}
                {hits.length > 0 && !busy ? (
                  <MessageScrollerItem>
                    <Sources hits={hits} />
                  </MessageScrollerItem>
                ) : null}
                {busy ? (
                  <MessageScrollerItem>
                    <Marker role="status">
                      <MarkerContent className="shimmer motion-reduce:shimmer-none">
                        Writing and sealing the reply…
                      </MarkerContent>
                    </Marker>
                  </MessageScrollerItem>
                ) : null}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
      )}

      {messages.length > CHAT_CONTEXT_MESSAGES ? (
        <Marker variant="separator">
          <MarkerContent>
            The model sees the latest {CHAT_CONTEXT_MESSAGES} messages of this conversation.
          </MarkerContent>
        </Marker>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {chatErrorText(error.message)}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!ready}
              onClick={() => void regenerate()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {!ready && disabledReason ? (
        <p className="text-sm text-muted-foreground">{disabledReason}</p>
      ) : null}

      <PromptInput onSubmit={(event) => void onSubmit(event)}>
        <PromptInputTextarea
          label="Prompt"
          labelHidden
          hint={hint ?? "A model reply is shown only after its encrypted audit record is stored."}
          value={prompt}
          maxLength={maxLength}
          disabled={!ready || busy}
          placeholder={placeholder}
          onChange={(event) => setPrompt(event.target.value)}
          actions={
            <>
              {messages.length > 0 && !conversationId ? (
                <InputGroupButton
                  size="sm"
                  aria-label="Clear local conversation"
                  onClick={() => {
                    setMessages([]);
                    lastAudit.current = null;
                    clearError();
                  }}
                >
                  Clear
                </InputGroupButton>
              ) : null}
              {busy ? (
                <InputGroupButton
                  size="sm"
                  variant="outline"
                  className="text-foreground"
                  onClick={() => void stop()}
                >
                  Stop
                </InputGroupButton>
              ) : null}
              <PromptInputSubmit disabled={!ready || !prompt.trim()} busy={busy} />
            </>
          }
        />
      </PromptInput>
    </div>
  );
}
