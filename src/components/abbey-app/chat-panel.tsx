"use client";

import { AppLink } from "@/components/site/app-link";
import { FlagIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routeOf, textOf, type AbbeyMessage } from "@/lib/abbey-app/chat";
import { commands } from "@/lib/abbey-app/commands";
import { personaOrder, personas } from "@/lib/abbey-app/personas";
import { nameOf, reason } from "@/lib/abbey-app/router";
import { site } from "@/lib/abbey-app/site";
import { ArtifactView } from "./artifact-views";
import { Avatar } from "./avatar";
import { useDemo } from "./use-demo";
import { Conversation, Message, MessageContent, Suggestion, Suggestions } from "./elements";
import { Prompt } from "./prompt";

const requests = [
  {
    name: "Trip costs table",
    ask: "make a table called Trip Costs with columns Item, Cost and Paid by",
  },
  {
    name: "Packing list",
    ask: "make a checklist called Packing with items passport, charger and raincoat",
  },
  { name: "Calculator", ask: "make a calculator" },
  { name: "Ask Aviva", ask: "Aviva, why does this function crash?" },
  { name: "All commands", ask: "/help" },
];

/** The email the app opens for you to read before you send it. Here it's only shown. */
function Report({
  message,
  asked,
  onClose,
}: {
  message: AbbeyMessage;
  asked: string;
  onClose: () => void;
}) {
  return (
    <section className="report" aria-label="Report a Problem">
      <p>
        <b>Report a Problem</b> opens an email like this one. You can change it, and nothing is sent
        until you send it.
      </p>
      <pre>{`To: Abbey support\nSubject: A problem with a reply\n\nWhat went wrong:\n\n\nI asked: ${asked || "(nothing)"}\nAbbey said: ${textOf(message)}`}</pre>
      <p>
        This page sends nothing. To reach us now, use the{" "}
        <AppLink to={site.supportUrl}>support page</AppLink>.
      </p>
      <button type="button" className="pill" onClick={onClose}>
        Close
      </button>
    </section>
  );
}

function Reply({ message, asked }: { message: AbbeyMessage; asked: string }) {
  const [reporting, setReporting] = useState(false);
  const route = routeOf(message);
  if (!route) {
    return (
      <Message from="assistant">
        <MessageContent className="note">
          {message.parts.map((part, at) =>
            part.type === "data-note" ? <p key={at}>{part.data}</p> : null,
          )}
        </MessageContent>
      </Message>
    );
  }
  return (
    <Message from="assistant" className="flex-row gap-3">
      <Avatar persona={route.persona} own={route.own} />
      <MessageContent className="gap-2">
        <p className="name">
          <b data-persona={route.own ? undefined : route.persona}>{nameOf(route)}</b>{" "}
          <small>{reason(route)}</small>
        </p>
        {message.parts.map((part, at) =>
          part.type === "text" ? (
            <p key={at}>{part.text}</p>
          ) : part.type === "data-artifact" ? (
            <ArtifactView key={at} id={message.id} spec={part.data} />
          ) : null,
        )}
        {reporting ? (
          <Report message={message} asked={asked} onClose={() => setReporting(false)} />
        ) : (
          <button type="button" className="quiet" onClick={() => setReporting(true)}>
            <FlagIcon /> Report a Problem
          </button>
        )}
      </MessageContent>
    </Message>
  );
}

/** What can go next while a message starts with "/" or "@". */
function Completions({ text, pick }: { text: string; pick: (text: string) => void }) {
  const { ownPersonas } = useDemo();
  const slash = text.match(/^\/([\w-]*)$/)?.[1]?.toLowerCase();
  const at = text.match(/^@([\w-]*)$/)?.[1]?.toLowerCase();
  const rows =
    slash !== undefined
      ? commands
          .filter(({ name }) => name.startsWith(slash))
          .map(({ name, takes, about }) => ({
            key: name,
            title: `/${name}`,
            about,
            next: takes ? `/${name} ` : `/${name}`,
          }))
      : at !== undefined
        ? [
            ...personaOrder.map((id) => ({ name: personas[id].name, about: personas[id].tagline })),
            ...ownPersonas.map(({ name, instructions }) => ({
              name,
              about: instructions || "Yours",
            })),
          ]
            .filter(({ name }) => name.toLowerCase().startsWith(at))
            .map(({ name, about }) => ({ key: name, title: `@${name}`, about, next: `@${name} ` }))
        : [];
  if (!rows.length) return null;
  return (
    <ul className="completions card" aria-label="Commands and personas">
      {rows.map(({ key, title, about, next }) => (
        <li key={key}>
          <button type="button" onClick={() => pick(next)}>
            <b>{title}</b>
            <small>{about}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Consent() {
  const { waiting, setWaiting, allow } = useDemo();
  if (!waiting) return null;
  const { name, place } = waiting.service;
  return (
    <section className="consent card" role="alertdialog" aria-label={`Send to ${name}?`}>
      <h3>Send this to {name}?</h3>
      <p>
        {place} would get your message, the chat so far, its attachments, your saved facts, and the
        instructions, files and open tasks of the chat’s project. Abbey asks once for each service,
        and you can turn it off in Privacy.
      </p>
      <div className="actions">
        <Button className="h-11 rounded-full px-5 text-base" onClick={allow}>
          Send to {name}
        </Button>
        <button type="button" className="pill" onClick={() => setWaiting(null)}>
          Don’t send
        </button>
      </div>
      <p>That’s the app’s question. On this page nothing is sent, whichever you press.</p>
    </section>
  );
}

export function ChatPanel() {
  const { messages, busy, ask, record, model, waiting, edit } = useDemo();
  const [text, setText] = useState("");
  const send = (words: string) => {
    if (!words.trim()) return;
    ask(words);
    setText("");
  };
  return (
    <div className="chat">
      <h2 className="sr-only" tabIndex={-1}>
        {record.title}
      </h2>
      <Conversation key={record.id} label="Demo chat" count={messages.length} busy={busy}>
        {!messages.length && !waiting && (
          <div className="begin">
            <h3>{record.temporary ? "A temporary chat" : "What would you like to do?"}</h3>
            <p>
              {record.temporary
                ? "It won’t be in your history or memory."
                : "Start with a name to ask one persona, type / for commands, or press something below."}
            </p>
          </div>
        )}
        {messages.map((message, at) =>
          message.role === "user" ? (
            <Message key={message.id} from="user">
              <MessageContent className="bubble">
                <p>{textOf(message)}</p>
              </MessageContent>
            </Message>
          ) : (
            <Reply key={message.id} message={message} asked={textOf(messages[at - 1])} />
          ),
        )}
        <Consent />
      </Conversation>
      <div className="composer">
        <Completions
          text={text}
          pick={(next) => {
            setText(next);
            document.getElementById("abbey-chat")?.focus();
          }}
        />
        <Suggestions className="chips" role="group" aria-label="Things to ask for">
          {record.persona && (
            <Suggestion
              suggestion="auto"
              variant="secondary"
              className="rounded-full px-4 text-[15px] font-medium"
              onClick={() => edit(record.id, { persona: undefined })}
            >
              Set to {personas[record.persona].name}, undo
            </Suggestion>
          )}
          {requests.map(({ name, ask: words }) => (
            <Suggestion
              key={name}
              suggestion={words}
              onClick={send}
              disabled={busy}
              variant="secondary"
              className="rounded-full px-4 text-[15px] font-medium"
            >
              {name}
            </Suggestion>
          ))}
        </Suggestions>
        <Prompt
          id="abbey-chat"
          label="Message"
          value={text}
          onValueChange={setText}
          disabled={busy}
          placeholder="Message Abbey, or / for commands"
          onSend={send}
        />
        <p className="fine">
          A demo in this page, set to {model.name}. There’s no model behind it, and nothing you type
          is sent anywhere.
        </p>
      </div>
    </div>
  );
}
