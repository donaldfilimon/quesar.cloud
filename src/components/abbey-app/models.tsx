"use client";

import { DownloadIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  appleFacts,
  claudeModels,
  finds,
  fits,
  goes,
  memorySizes,
  ownModels,
  providers,
  providerSource,
  searchServices,
  sharedMemory,
  sourceNamed,
  sources,
  type SourceId,
} from "@/lib/abbey-app/models";
import { useDemo } from "./use-demo";
import { Heading, PageTitle, Picks, Rows, Segments, Switch, Tag } from "./parts";

function Finder() {
  const [on, setOn] = useState(false);
  return (
    <section className="card">
      <h3>
        Find AI on This Mac <Tag>Mac</Tag>
      </h3>
      <p>
        Abbey asks first, then lists the AI you already have. It connects nothing until you choose
        it, and never reads your keys.
      </p>
      {on ? (
        <div className="found-ai">
          <p>
            <b>Model servers it looks for</b>
            {finds.servers.join(", ")}
          </p>
          <p>
            <b>Apps and agents it looks for</b>
            {finds.apps.join(", ")}
          </p>
          <p>A web page can’t look at your Mac, so this is the list and not what you have.</p>
        </div>
      ) : (
        <Button
          variant="secondary"
          className="mt-3 h-11 rounded-full px-5 text-base"
          onClick={() => setOn(true)}
        >
          <SearchIcon /> See what it looks for
        </Button>
      )}
    </section>
  );
}

function Catalog() {
  const [memory, setMemory] = useState<(typeof memorySizes)[number]>(16);
  const { connect, setUp } = useDemo();
  const [picked, setPicked] = useState<string | null>(null);
  const models = fits(memory);
  return (
    <>
      <div className="form">
        <div className="between">
          <span id="memory-size">Your server’s memory</span>
          <Segments
            label="Your server’s memory"
            name="memory"
            value={String(memory)}
            onPick={(id) => setMemory(Number(id) as typeof memory)}
            items={memorySizes.map((size) => ({ id: String(size), name: `${size} GB` }))}
          />
        </div>
        {models.map(({ id, group, gigabytes, memory: needs }) => (
          <div key={id} className="between">
            <span>
              <b className="mono">{id}</b>
              <small>
                {group}, {gigabytes.toFixed(1)} GB, for {needs} GB of memory and up
              </small>
            </span>
            <button
              type="button"
              className="pill"
              aria-pressed={picked === id && setUp.includes("server")}
              aria-label={`Use ${id}`}
              onClick={() => {
                setPicked(id);
                connect("server");
              }}
            >
              {picked === id && setUp.includes("server") ? (
                "In Use"
              ) : (
                <>
                  <DownloadIcon /> Get
                </>
              )}
            </button>
          </div>
        ))}
      </div>
      <p className="footnote" aria-live="polite">
        {models.length} of the 14 in Abbey’s list fit in {memory} GB. In the app, your Ollama server
        downloads the one you press. Here, nothing is downloaded.
      </p>
    </>
  );
}

export function Models() {
  const { model, choose, connect, setUp, ready, opinions, setOpinions } = useDemo();
  const [claude, setClaude] = useState("opus");
  const [service, setService] = useState("wikipedia");
  const [shared, setShared] = useState("off");
  const added = setUp.filter((id) => id.startsWith("provider:")).map(sourceNamed);
  const all = [...sources, ...added];
  return (
    <div className="page narrow">
      <PageTitle lead="You decide how far a message travels. Choose one to see where your words would go.">
        Models
      </PageTitle>
      <div className="form answer" aria-live="polite">
        <p>
          <span>Chosen now</span> <b>{model.name}</b>
        </p>
        <p>
          {goes(model)}
          {model.needs &&
            ` It needs ${model.needs}. On this page it’s pretend, so there’s nothing to enter.`}
        </p>
      </div>

      <Heading>Answers come from</Heading>
      <Picks
        label="Model"
        name="model"
        value={model.id}
        onPick={(id) => choose(id as SourceId)}
        items={all.map(({ id, name, place, stays, waiting }) => ({
          id,
          name: waiting ? (
            <>
              {name} <Tag>{waiting}</Tag>
            </>
          ) : (
            name
          ),
          text: `${place}. ${stays}.`,
          off: Boolean(waiting),
        }))}
      />
      <p className="footnote">
        What each one needs is below. With Second Opinions on, the other models you choose there see
        the chat too.
      </p>

      <div className="mt-6">
        <Finder />
      </div>

      <Heading>Apple’s model</Heading>
      <Rows items={appleFacts} />

      <Heading>Abbey’s own engine</Heading>
      <Rows
        items={[
          ...ownModels.map(({ name, size, text }) => ({ title: name, text: `${size}. ${text}` })),
          {
            title: "Bring your own",
            text: "Add a folder that holds a Qwen2 or Qwen3 model. On a Mac, Qwen3.5 works too.",
          },
        ]}
      />
      <p className="footnote">
        Downloads come from Hugging Face, once. After that it works offline.
      </p>

      <Heading>Your model server</Heading>
      <Rows
        items={[
          {
            title: "Address",
            text: "Anything that speaks the OpenAI format: Ollama, LM Studio, MLX, Exo, llama.cpp, vLLM or Jan. Abbey checks it and lists the models it has.",
          },
        ]}
      />
      <div className="mt-4">
        <Catalog />
      </div>

      <Heading>Claude</Heading>
      <Picks
        label="Claude model"
        name="claude"
        value={claude}
        onPick={setClaude}
        items={claudeModels}
      />
      <p className="footnote">
        With your own API key, kept in the Keychain. Anthropic bills you. You can type another
        model’s ID and choose how hard it thinks.
      </p>

      <Heading>Abbey Relay</Heading>
      <Rows
        items={[
          {
            title: "A server you run",
            text: "It keeps the key, finishes long replies while your phone is locked, and turns on Agents, Automations and Research.",
          },
          {
            title: "Connectors and devices",
            text: "Give it tool servers, and a token of its own for each device.",
          },
        ]}
      />

      <Heading>Other AI providers</Heading>
      <div className="card">
        <p>Each uses your own key, and joins the list at the top once it’s added.</p>
        <div className="actions">
          {providers.map((name) => {
            const { id } = providerSource(name);
            const has = setUp.includes(id);
            return (
              <button
                key={name}
                type="button"
                className="pill"
                aria-pressed={has}
                disabled={has}
                onClick={() => connect(id)}
              >
                {has ? `${name} added` : `Add ${name}`}
              </button>
            );
          })}
        </div>
      </div>

      <Heading>Web search</Heading>
      <Picks
        label="Web search service"
        name="search-service"
        value={service}
        onPick={setService}
        items={searchServices}
      />

      <Heading>Second opinions</Heading>
      <div className="form">
        {ready
          .filter(({ id }) => id !== model.id)
          .map(({ id, name, place, stays }) => (
            <Switch
              key={id}
              title={name}
              text={`${place}. ${stays}.`}
              on={opinions.includes(id)}
              onChange={(on) =>
                setOpinions(on ? [...opinions, id] : opinions.filter((other) => other !== id))
              }
            />
          ))}
        {ready.length < 2 && (
          <p>Models you’ve set up appear here. Choose a second one above to try it.</p>
        )}
      </div>
      <p className="footnote">
        They weigh in before the one that replies. You can also ask Abbey, Aviva and Abi together.
        Voice chats skip it.
      </p>

      <Heading>Remember other chats</Heading>
      <Picks
        label="Who may see passages from your other chats"
        name="shared"
        value={shared}
        onPick={setShared}
        items={sharedMemory}
      />
    </div>
  );
}
