"use client";

import {
  CalculatorIcon,
  ChartColumnIcon,
  ChevronRightIcon,
  ListChecksIcon,
  SquareKanbanIcon,
} from "lucide-react";
import { useState } from "react";
import { goes } from "@/lib/abbey-app/models";
import { personaOrder, personas } from "@/lib/abbey-app/personas";
import { nameOf, reason } from "@/lib/abbey-app/router";
import { release } from "@/lib/abbey-app/site";
import { abbeyApp } from "@/lib/mlai/categories/abbey-app";
import { Avatar } from "./avatar";
import { BetaButton } from "./beta-button";
import { openLink } from "./open-link";
import { useDemo } from "./use-demo";
import { Orb } from "./orb";
import { Prompt } from "./prompt";
import { TaskList } from "./work";

const made = [
  { name: "Board", icon: SquareKanbanIcon, ask: "make a planning board" },
  { name: "Chart", icon: ChartColumnIcon, ask: "make a bar chart of monthly sales" },
  {
    name: "Checklist",
    icon: ListChecksIcon,
    ask: "make a checklist called Packing with items passport, charger and raincoat",
  },
  { name: "Calculator", icon: CalculatorIcon, ask: "make a calculator" },
];

export function Today() {
  const { draft, setDraft, current, currentText, ask, busy, model, go, chats, openChat } =
    useDemo();
  const [typing, setTyping] = useState(false);
  const recent = chats
    .filter((chat) => !chat.put && !chat.temporary && chat.chat.messages.length)
    .slice(0, 3);
  return (
    <div className="page">
      <section className="hero card">
        <Orb
          persona={current.persona}
          mood={busy ? "thinking" : typing ? "listening" : "resting"}
        />
        <div>
          <h1 tabIndex={-1}>{abbeyApp.title}</h1>
          <p>{abbeyApp.lede}</p>
          <div className="get">
            <BetaButton long className="min-h-12 px-6" />
            <span>{release.how}</span>
          </div>
        </div>
      </section>

      <section className="asking" aria-label="Try a message">
        <Prompt
          id="abbey-ask"
          label="Type a message and see who would answer"
          value={draft}
          onValueChange={setDraft}
          onFocusChange={setTyping}
          disabled={busy}
          placeholder="Ask Abbey anything"
          onSend={ask}
          className="h-15 rounded-[30px]"
        />
        <p className="who" aria-live="polite">
          <Avatar persona={current.persona} own={current.own} />
          <span>
            <b>{nameOf(current)} would answer</b> {reason(current, currentText)}
          </span>
        </p>
      </section>

      <div className="cards">
        <section className="card">
          <h3>Make something</h3>
          <p>Ask for a tool and use it right away. Then change it by asking.</p>
          <div className="quick">
            {made.map(({ name, icon: Icon, ask: words }) => (
              <button key={name} type="button" disabled={busy} onClick={() => ask(words)}>
                <Icon /> {name}
              </button>
            ))}
          </div>
        </section>
        <section className="card">
          <h3>Three personas</h3>
          <p>Call one by name, or leave it to Abbey. Press one to try it above.</p>
          <ul className="list">
            {personaOrder.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => setDraft(personas[id].example)}>
                  <Avatar persona={id} />
                  <span>
                    <b>{personas[id].name}</b>
                    <small>{personas[id].tagline}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h3>Tasks</h3>
          <TaskList label="New task" />
        </section>
        <section className="card">
          <h3>Recent chats</h3>
          <ul className="list">
            {recent.map((chat) => (
              <li key={chat.id}>
                <button type="button" onClick={() => openChat(chat.id)}>
                  <span>
                    <b>{chat.title}</b>
                    <small>Carry on where you stopped</small>
                  </span>
                  <ChevronRightIcon className="more" />
                </button>
              </li>
            ))}
            <li>
              <a href="#chats" onClick={(event) => openLink(event, () => go("chats"))}>
                <span>
                  <b>All chats</b>
                  <small>Pinned, archived and recently deleted</small>
                </span>
                <ChevronRightIcon className="more" />
              </a>
            </li>
          </ul>
        </section>
        <section className="card">
          <h3>Where your words go</h3>
          <p>{goes(model)}</p>
          <ul className="list">
            <li>
              <a href="#models" onClick={(event) => openLink(event, () => go("models"))}>
                <span>
                  <b>{model.name}</b>
                  <small>Choose another model to see what changes</small>
                </span>
                <ChevronRightIcon className="more" />
              </a>
            </li>
          </ul>
        </section>
        <section className="card">
          <h3>What you need</h3>
          <p>
            iOS 27, iPadOS 27 or macOS 27. Abbey is free, and a paid service you connect bills you
            itself.
          </p>
          <ul className="list">
            <li>
              <a href="#beta" onClick={(event) => openLink(event, () => go("beta"))}>
                <span>
                  <b>{release.title}</b>
                  <small>How to install it, and what to expect</small>
                </span>
                <ChevronRightIcon className="more" />
              </a>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
