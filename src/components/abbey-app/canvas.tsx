"use client";

import { useRef, useState } from "react";
import { canvasStarts } from "@/lib/abbey-app/content";
import { Heading, PageTitle, Rows } from "./parts";

type Node = { id: string; kind: string; text: string; x: number; y: number };

const nodes: Node[] = [
  { id: "notes", kind: "Notes", text: "Ideas for the school fair", x: 2, y: 8 },
  { id: "guide", kind: "Guide", text: "Keep it under $200", x: 6, y: 62 },
  { id: "step", kind: "AI step", text: "Turn these into jobs, with who and when", x: 37, y: 34 },
  { id: "board", kind: "Planning board", text: "To Do, Doing and Done", x: 70, y: 36 },
];
const wires = [
  ["notes", "step"],
  ["guide", "step"],
  ["step", "board"],
] as const;
const size = { w: 26, h: 28 };
const kept = (value: number, top: number) => Math.min(top, Math.max(0, value));

/** Linked cards to drag, or to move with the arrow keys. */
function Workflow() {
  const [cards, setCards] = useState(nodes);
  const field = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const move = (id: string, x: number, y: number) =>
    setCards((old) =>
      old.map((card) =>
        card.id === id ? { ...card, x: kept(x, 100 - size.w), y: kept(y, 100 - size.h) } : card,
      ),
    );
  const at = (id: string) => cards.find((card) => card.id === id)!;
  return (
    <div
      ref={field}
      className="workflow card"
      onPointerMove={(event) => {
        const box = field.current?.getBoundingClientRect();
        if (!held.current || !box) return;
        move(
          held.current.id,
          ((event.clientX - box.left) / box.width) * 100 - held.current.dx,
          ((event.clientY - box.top) / box.height) * 100 - held.current.dy,
        );
      }}
      onPointerUp={() => {
        held.current = null;
      }}
      onPointerCancel={() => {
        held.current = null;
      }}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {wires.map(([from, to]) => {
          const a = at(from),
            b = at(to);
          const [x1, y1, x2, y2] = [a.x + size.w, a.y + size.h / 2, b.x, b.y + size.h / 2];
          return (
            <path
              key={from + to}
              d={`M${x1} ${y1}C${x1 + 7} ${y1} ${x2 - 7} ${y2} ${x2} ${y2}`}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {cards.map((card) => (
        <button
          key={card.id}
          type="button"
          style={{
            left: `${card.x}%`,
            top: `${card.y}%`,
            width: `${size.w}%`,
            minHeight: `${size.h}%`,
          }}
          aria-label={`${card.kind}: ${card.text}. Use the arrow keys to move it.`}
          data-kind={card.id}
          onPointerDown={(event) => {
            const box = field.current?.getBoundingClientRect();
            if (!box) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            held.current = {
              id: card.id,
              dx: ((event.clientX - box.left) / box.width) * 100 - card.x,
              dy: ((event.clientY - box.top) / box.height) * 100 - card.y,
            };
          }}
          onKeyDown={(event) => {
            const [dx, dy] = {
              ArrowLeft: [-3, 0],
              ArrowRight: [3, 0],
              ArrowUp: [0, -4],
              ArrowDown: [0, 4],
            }[event.key] ?? [0, 0];
            if (!dx && !dy) return;
            event.preventDefault();
            move(card.id, card.x + dx!, card.y + dy!);
          }}
        >
          <small>{card.kind}</small>
          <b>{card.text}</b>
        </button>
      ))}
    </div>
  );
}

export function Canvas() {
  return (
    <div className="page">
      <PageTitle lead="Design app screens and 3D scenes, build a web page, or link cards that hand their words to the next.">
        Canvas
      </PageTitle>
      <Heading>Brainstorm to Action Board</Heading>
      <Workflow />
      <p className="footnote">
        Move the cards around. In the app you’d press Run, and each card passes its words to the
        next. This page has no model, so it can’t run.
      </p>
      {canvasStarts.map(({ title, note, items }) => (
        <section key={title}>
          <Heading>{title}</Heading>
          <Rows items={items} wide />
          <p className="footnote">{note}</p>
        </section>
      ))}
    </div>
  );
}
