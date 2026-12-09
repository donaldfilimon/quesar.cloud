"use client";

import { type FormEvent, useDeferredValue, useState } from "react";
import { Conversation, ConversationEmpty } from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Response } from "@/components/ai-elements/response";
import { Sources } from "@/components/ai-elements/sources";
import { scoreMessage } from "@/components/apps/persona-score";
import { catalogHits, localDeskReply, type CatalogHit } from "@/lib/catalog-search";
import { Link } from "@/framework/router";

type Turn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  hits: CatalogHit[];
  persona: string;
};

/**
 * Static-safe generative explorer: lexical catalog search + local persona
 * scoring. No live LLM — same AI Elements chrome as the signed-in desk.
 */
export function CatalogExplorer() {
  const [prompt, setPrompt] = useState("What does WDBX implement in this repository?");
  const deferred = useDeferredValue(prompt);
  const previewHits = catalogHits(deferred, 3);
  const [turns, setTurns] = useState<Turn[]>([]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    const hits = catalogHits(text, 4);
    const scores = scoreMessage(text);
    const persona = scores.alpha > 0.55 ? "abbey" : scores.alpha < 0.35 ? "aviva" : "abi";
    const reply = `${localDeskReply(persona, hits)} Local persona score α=${scores.alpha.toFixed(2)} (${persona}).`;
    setTurns((rows) => [
      ...rows,
      { id: crypto.randomUUID(), role: "user", text, hits: [], persona },
      { id: crypto.randomUUID(), role: "assistant", text: reply, hits, persona },
    ]);
    setPrompt("");
  }

  return (
    <div className="catalog-explorer grid gap-4">
      <Conversation className="max-h-[min(28rem,50vh)]">
        {turns.length === 0 ? (
          <ConversationEmpty>
            Ask the on-site architecture catalog. This explorer stays local — no model call.
          </ConversationEmpty>
        ) : (
          turns.map((turn) => (
            <Message key={turn.id} from={turn.role}>
              <MessageContent>
                <Response>{turn.text}</Response>
                {turn.hits.length > 0 ? <Sources hits={turn.hits} /> : null}
              </MessageContent>
            </Message>
          ))
        )}
      </Conversation>

      {turns.length === 0 && previewHits.some((hit) => hit.score > 0) ? (
        <Sources hits={previewHits} title="Live preview matches" />
      ) : null}

      <PromptInput onSubmit={onSubmit} className="bg-bg-elevated">
        <PromptInputTextarea
          label="Explore the catalog"
          hint="Lexical retrieval over architecture nodes. Sign in for the streaming desk."
          value={prompt}
          maxLength={400}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/dashboard" className="text-sm font-medium text-accent hover:underline">
            Open the signed-in desk →
          </Link>
          <PromptInputSubmit disabled={!prompt.trim()}>Search locally</PromptInputSubmit>
        </div>
      </PromptInput>
    </div>
  );
}
