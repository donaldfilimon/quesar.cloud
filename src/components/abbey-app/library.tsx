"use client";

import { CheckIcon, ExternalLinkIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { personaExtras } from "@/lib/abbey-app/content";
import { newId, type Fact } from "@/lib/abbey-app/demo";
import { knownSites, readAddress } from "@/lib/abbey-app/links";
import { ownColors, personaOrder, personas } from "@/lib/abbey-app/personas";
import { Avatar } from "./avatar";
import { useDemo } from "./use-demo";
import { Actions, AddField, Heading, PageTitle, Rows } from "./parts";

const inAMonth = () =>
  new Date(Date.now() + 30 * 86_400_000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

function FactRow({ fact }: { fact: Fact }) {
  const { facts, setFacts } = useDemo();
  const [text, setText] = useState<string | null>(null);
  const set = (part: Partial<Fact>) =>
    setFacts(facts.map((one) => (one.id === fact.id ? { ...one, ...part } : one)));
  return (
    <li>
      {text === null ? (
        <p className="open">
          <b>{fact.text}</b>
          <small>
            {fact.from}
            {fact.until ? `. Forgotten after ${fact.until}` : ""}
          </small>
        </p>
      ) : (
        <form
          className="add open"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) set({ text: text.trim() });
            setText(null);
          }}
        >
          <input
            type="text"
            aria-label="Fact"
            value={text}
            maxLength={300}
            autoFocus
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit" variant="secondary" className="h-11 rounded-full px-5 text-base">
            Save
          </Button>
        </form>
      )}
      {!fact.confirmed && (
        <button type="button" className="pill" onClick={() => set({ confirmed: true })}>
          <CheckIcon /> Keep
        </button>
      )}
      {fact.confirmed && text === null && (
        <button
          type="button"
          className="pill"
          onClick={() => set({ until: fact.until ? undefined : inAMonth() })}
        >
          {fact.until ? "Keep always" : "Keep for 30 days"}
        </button>
      )}
      {text === null && (
        <button
          type="button"
          className="icon"
          aria-label={`Edit “${fact.text}”`}
          onClick={() => setText(fact.text)}
        >
          <PencilIcon />
        </button>
      )}
      <button
        type="button"
        className="icon"
        aria-label={`Forget “${fact.text}”`}
        onClick={() => setFacts(facts.filter((one) => one.id !== fact.id))}
      >
        <Trash2Icon />
      </button>
    </li>
  );
}

export function Memory() {
  const { facts, addFact } = useDemo();
  const unsure = facts.filter((fact) => !fact.confirmed);
  const sure = facts.filter((fact) => fact.confirmed);
  return (
    <div className="page narrow">
      <PageTitle lead="Facts Abbey keeps in mind in every chat. You see each one, where it came from, and can change or forget it.">
        Memory
      </PageTitle>
      <div className="mt-5">
        <AddField
          label="New fact"
          placeholder="I take the 8:15 train to work"
          action="Remember"
          onAdd={addFact}
        />
      </div>
      {unsure.length > 0 && (
        <>
          <Heading>To confirm</Heading>
          <ul className="form items">
            {unsure.map((fact) => (
              <FactRow key={fact.id} fact={fact} />
            ))}
          </ul>
          <p className="footnote">
            Something a model noticed isn’t treated as a fact until you keep it.
          </p>
        </>
      )}
      <Heading>Facts</Heading>
      {sure.length ? (
        <ul className="form items">
          {sure.map((fact) => (
            <FactRow key={fact.id} fact={fact} />
          ))}
        </ul>
      ) : (
        <p className="form empty">Nothing yet. Add a fact above, or type /remember in a chat.</p>
      )}
      <Heading>In the app</Heading>
      <Rows
        items={[
          {
            title: "Teach Abi",
            text: "Give lessons in your own words. Abi checks each one before it’s used.",
          },
          {
            title: "Claude’s Notes",
            text: "What Claude writes down for itself while it works for you, kept where you can read it.",
          },
          { title: "Export", text: "Take every fact with you as a file." },
        ]}
      />
    </div>
  );
}

export function Links() {
  const { links, setLinks } = useDemo();
  const [problem, setProblem] = useState("");
  const add = (typed: string) => {
    const read = readAddress(typed);
    if (!read.ok) {
      setProblem(read.why);
      return false;
    }
    setProblem("");
    if (!links.some((link) => link.url === read.url))
      setLinks([{ id: newId("link"), name: read.name, host: read.host, url: read.url }, ...links]);
    return true;
  };
  return (
    <div className="page narrow">
      <PageTitle lead="The apps and sites you use, one press away. In a chat, say “link my GitHub”.">
        Links
      </PageTitle>
      <div className="mt-5">
        <AddField label="Address or name" placeholder="github.com" onAdd={add} problem={problem} />
      </div>
      <Actions>
        {knownSites.map(({ name }) => (
          <button key={name} type="button" className="pill" onClick={() => add(name)}>
            {name}
          </button>
        ))}
      </Actions>
      <Heading>Saved</Heading>
      {links.length ? (
        <ul className="form items">
          {links.map((link) => (
            <li key={link.id}>
              <a className="open" href={link.url} target="_blank" rel="noreferrer">
                <b>{link.name}</b>
                <small>{link.host}</small>
              </a>
              <ExternalLinkIcon className="more" />
              <button
                type="button"
                className="icon"
                aria-label={`Remove ${link.name}`}
                onClick={() => setLinks(links.filter((one) => one.id !== link.id))}
              >
                <Trash2Icon />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="form empty">Nothing saved. Add an address, or press a name above.</p>
      )}
      <p className="footnote">
        Abbey refuses addresses with a password in them, and plain http outside your own network.
      </p>
    </div>
  );
}

export function Personas() {
  const { ask, busy, ownPersonas, setOwnPersonas } = useDemo();
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [color, setColor] = useState<string>(ownColors[0]);
  const taken = [...personaOrder, ...ownPersonas.map((one) => one.name.toLowerCase())].includes(
    name.trim().toLowerCase(),
  );
  return (
    <div className="page">
      <PageTitle lead="Three share every chat. Call one by name, pin one, or let Abbey choose. Each reply tells you why that persona answered.">
        Personas
      </PageTitle>
      <div className="trio">
        {personaOrder.map((id) => {
          const { name: called, summary, strengths, example } = personas[id];
          return (
            <section key={id} className="card persona">
              <Avatar persona={id} large />
              <h3>{called}</h3>
              <p>{summary}</p>
              <ul>
                {strengths.map((strength) => (
                  <li key={strength}>
                    <CheckIcon data-persona={id} /> {strength}
                  </li>
                ))}
              </ul>
              <button type="button" className="try" disabled={busy} onClick={() => ask(example)}>
                Try “{example}”
              </button>
            </section>
          );
        })}
      </div>

      <Heading>Your own</Heading>
      {ownPersonas.length > 0 && (
        <ul className="form items mb-4">
          {ownPersonas.map((own) => (
            <li key={own.name}>
              <Avatar persona="abbey" own={own} />
              <p className="open">
                <b>{own.name}</b>
                <small>{own.instructions || "No instructions yet"}</small>
              </p>
              <button
                type="button"
                className="pill"
                disabled={busy}
                onClick={() => ask(`${own.name}, say hello`)}
              >
                Start a chat
              </button>
              <button
                type="button"
                className="icon"
                aria-label={`Delete ${own.name}`}
                onClick={() => setOwnPersonas(ownPersonas.filter((one) => one !== own))}
              >
                <Trash2Icon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || taken) return;
          setOwnPersonas([
            ...ownPersonas,
            { name: name.trim(), instructions: instructions.trim(), color },
          ]);
          setName("");
          setInstructions("");
        }}
      >
        <p>
          Give one a name, instructions and a color. It answers when you start a message with its
          name. In the app it can have a voice and a model of its own too.
        </p>
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={name}
            maxLength={24}
            placeholder="Nova"
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {taken && (
          <p role="alert" className="mt-1">
            That name is taken.
          </p>
        )}
        <label className="field">
          <span>Instructions</span>
          <textarea
            value={instructions}
            rows={2}
            maxLength={400}
            placeholder="You’re an astronomy guide. Keep it simple."
            onChange={(event) => setInstructions(event.target.value)}
          />
        </label>
        <fieldset className="swatches">
          <legend>Color</legend>
          {ownColors.map((one, at) => (
            <label key={one}>
              <input
                type="radio"
                name="color"
                checked={color === one}
                onChange={() => setColor(one)}
                aria-label={["Blue", "Pink", "Orange", "Teal", "Gray"][at]}
              />
              <i style={{ background: one }} />
            </label>
          ))}
        </fieldset>
        <Button
          type="submit"
          disabled={!name.trim() || taken}
          className="mt-4 h-11 rounded-full px-5 text-base"
        >
          Create
        </Button>
      </form>

      <Heading>Make them yours</Heading>
      <Rows items={personaExtras} />
    </div>
  );
}
