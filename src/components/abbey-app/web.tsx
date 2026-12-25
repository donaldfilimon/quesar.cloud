"use client";

import { useState } from "react";
import { webServices } from "@/lib/abbey-app/content";
import { useDemo } from "./use-demo";
import { Heading, PageTitle, Rows, Segments } from "./parts";
import { Prompt } from "./prompt";

const ideas = [
  "How do tides work?",
  "Which trees grow fastest in shade?",
  "What is actor isolation in Swift?",
  "Who invented the bicycle?",
];
type Depth = "quick" | "deep";

const list = new Intl.ListFormat("en-US", { type: "conjunction" });

export function Web() {
  const { model, web, setWeb } = useDemo();
  const [places, setPlaces] = useState<string[]>(["encyclopedia", "papers"]);
  const { words, asked } = web;
  const depth: Depth = web.deep ? "deep" : "quick";

  const looks =
    depth === "quick"
      ? ["Wikipedia"]
      : webServices.filter(({ id }) => places.includes(id)).map(({ name }) => name);
  const go = (text: string) => {
    if (text.trim()) setWeb({ ...web, words: text, asked: text.trim() });
  };
  return (
    <div className="page narrow">
      <PageTitle lead="Ask a question and get a short overview, with the pages it came from.">
        Web
      </PageTitle>
      <div className="mt-5">
        <Prompt
          id="abbey-web"
          label="Search the web"
          value={words}
          onValueChange={(next) => setWeb({ ...web, words: next })}
          placeholder="What do you want to know?"
          onSend={go}
        />
      </div>
      <div className="between bare">
        <Segments
          label="How deep"
          name="depth"
          items={[
            { id: "quick", name: "Quick Search" },
            { id: "deep", name: "Deep Search" },
          ]}
          value={depth}
          onPick={(next) => setWeb({ ...web, deep: next === "deep" })}
        />
      </div>
      {depth === "deep" && (
        <fieldset className="chosen">
          <legend>Where it looks</legend>
          {webServices.map(({ id, name, about }) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={places.includes(id)}
                onChange={(event) =>
                  setPlaces(
                    event.target.checked ? [...places, id] : places.filter((one) => one !== id),
                  )
                }
              />
              <span>
                <b>{name}</b>
                <small>{about}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div aria-live="polite">
        {asked && (
          <section className="card mt-5">
            <h3>{asked}</h3>
            {looks.length ? (
              <>
                <p>
                  In the app, these words would go to {list.format(looks)}
                  {depth === "deep" && ", with more searches made from them"}. Then {model.name}{" "}
                  would write the overview from the pages it finds, with each source beside it.
                </p>
                <p>
                  This page has sent nothing.{" "}
                  <a
                    href={`https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(asked)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Search Wikipedia yourself
                  </a>
                </p>
              </>
            ) : (
              <p>Choose at least one place to look.</p>
            )}
          </section>
        )}
      </div>
      <Heading>Something new</Heading>
      <ul className="form ideas">
        {ideas.map((idea) => (
          <li key={idea}>
            <button type="button" onClick={() => go(idea)}>
              {idea}
            </button>
          </li>
        ))}
      </ul>
      <Heading>In the app</Heading>
      <Rows
        items={[
          {
            title: "Continue in a chat",
            text: "Take the answer and its sources into a chat and keep asking.",
          },
          { title: "Read here", text: "Open a page inside Abbey, or save it to Links." },
          {
            title: "Searched lately",
            text: "Your searches and the pages you opened, on this device only. Clear them whenever you like.",
          },
          {
            title: "In any chat",
            text: "Turn on Web Search, or type /web. Abbey says when it has looked something up.",
          },
        ]}
      />
    </div>
  );
}
