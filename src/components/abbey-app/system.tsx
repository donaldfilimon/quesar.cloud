"use client";

import { AppLink } from "@/components/site/app-link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { computeFacts, intros, privacyFacts, relaySteps } from "@/lib/abbey-app/content";
import { sourceNamed } from "@/lib/abbey-app/models";
import { site } from "@/lib/abbey-app/site";
import { openLink } from "./open-link";
import { useDemo } from "./use-demo";
import { Heading, PageTitle, Rows, Switch } from "./parts";

/** Agents, Automations and Research: what each does, and how to turn it on. */
export function RelayPage({ page }: { page: keyof typeof intros }) {
  const { go } = useDemo();
  const { title, summary, points, examples } = intros[page];
  return (
    <div className="page narrow">
      <PageTitle lead={summary}>{title}</PageTitle>
      <div className="mt-5">
        <Rows items={points} />
      </div>
      <Heading>For example</Heading>
      <ul className="form quotes">
        {examples.map((example) => (
          <li key={example}>“{example}”</li>
        ))}
      </ul>
      <Heading tag="Relay">Turn it on</Heading>
      <ol className="form steps">
        {relaySteps.map((step) => (
          <li key={step}>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="footnote">
        Abbey Relay is a server you run yourself, with your own Anthropic key. Until it’s set up,
        the app shows this same page.{" "}
        <a href="#models" onClick={(event) => openLink(event, () => go("models"))}>
          See it in Models
        </a>
      </p>
    </div>
  );
}

const sampleCode = "4 7 1  9 0 2";

export function Compute() {
  const { connect, setSetUp, setUp, choose, model } = useDemo();
  const [on, setOn] = useState(false);
  const [step, setStep] = useState<"found" | "code">("found");
  const paired = setUp.includes("nearby");
  const unpair = () => {
    if (model.id === "nearby") choose("device");
    setSetUp((old) => old.filter((id) => id !== "nearby"));
    setStep("found");
  };
  return (
    <div className="page narrow">
      <PageTitle lead="Let a nearby Mac do the thinking. Requests between paired devices are encrypted and stay on your network.">
        Compute
      </PageTitle>
      <div className="form mt-5">
        <Switch
          title="Local Network Compute"
          text="Off until you turn it on. Then Abbey looks for your other devices running Abbey."
          on={on}
          onChange={(next) => {
            setOn(next);
            if (!next) unpair();
          }}
        />
        {on && (
          <div className="pair" aria-live="polite">
            <p>
              <b>A pretend Mac</b>
              <small>
                {paired
                  ? "Paired. Two models to share."
                  : "macOS, 32 GB. A web page can’t see your real devices."}
              </small>
            </p>
            {paired ? (
              <div className="actions">
                <button
                  type="button"
                  className="pill"
                  aria-pressed={model.id === "nearby"}
                  onClick={() => choose("nearby")}
                >
                  {model.id === "nearby" ? "Answering your chats" : "Use for chats"}
                </button>
                <button type="button" className="pill" onClick={unpair}>
                  Remove
                </button>
              </div>
            ) : step === "found" ? (
              <Button
                variant="secondary"
                className="h-11 rounded-full px-5 text-base"
                onClick={() => setStep("code")}
              >
                Pair
              </Button>
            ) : (
              <>
                <output className="code">{sampleCode}</output>
                <p>
                  In the app, both screens show the same six digits. If they match, press Codes
                  Match here and allow it there.
                </p>
                <div className="actions">
                  <Button
                    className="h-11 rounded-full px-5 text-base"
                    onClick={() => connect("nearby")}
                  >
                    Codes Match
                  </Button>
                  <button type="button" className="pill" onClick={() => setStep("found")}>
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <Heading>In the app</Heading>
      <Rows items={computeFacts} />
      <p className="footnote">
        To split one model across several Macs, connect a cluster server, such as Exo, as your Local
        Server.
      </p>
    </div>
  );
}

export function Privacy() {
  const { allowed, setAllowed, model } = useDemo();
  return (
    <div className="page narrow">
      <PageTitle lead="What leaves your device, where it goes, and how to stop it. In the app this is Settings, then Privacy.">
        Privacy
      </PageTitle>
      <Heading>Services that may get your messages</Heading>
      {allowed.length ? (
        <div className="form">
          {allowed.map((id) => {
            const { name, place } = sourceNamed(id);
            return (
              <Switch
                key={id}
                title={name}
                text={`${place}. Turn this off and Abbey asks again.`}
                on
                onChange={() => setAllowed(allowed.filter((other) => other !== id))}
              />
            );
          })}
        </div>
      ) : (
        <p className="form empty">
          {model.reach === 2
            ? `None yet. Abbey asks before your first message to ${model.name}.`
            : "None. Choose an outside service in Models, send a message, and Abbey asks you first."}
        </p>
      )}
      <Heading>How it works</Heading>
      <Rows items={privacyFacts} />
      <p className="footnote">
        <AppLink to={site.privacyUrl}>Read the app’s privacy policy</AppLink>
      </p>
    </div>
  );
}
