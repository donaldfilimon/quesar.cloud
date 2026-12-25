"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { codeFacts, codeModes, type CodeMode } from "@/lib/abbey-app/content";
import { Heading, PageTitle, Rows, Segments, Tag } from "./parts";

const steps = [
  {
    title: "Allow a folder, in Terminal",
    run: "abbey code allow ~/path/to/project",
    text: "Only this command can add a folder, so the app can’t give itself more.",
  },
  {
    title: "Leave this running",
    run: "abbey serve --show-token",
    text: "Abbey itself may not run programs, so this does it. It listens on this Mac only.",
  },
];

/** The same request in each mode: an edit, then a command. */
function Session() {
  const [mode, setMode] = useState<CodeMode>("ask");
  const [edit, setEdit] = useState<"asked" | "made" | "refused">("asked");
  const [command, setCommand] = useState<"asked" | "allowed" | "refused">("asked");
  const done = mode === "accept" ? edit !== "refused" : edit === "made";
  const again = (next: CodeMode) => {
    setMode(next);
    setEdit("asked");
    setCommand("asked");
  };
  return (
    <div className="card session">
      <Segments label="Mode" name="code-mode" items={codeModes} value={mode} onPick={again} />
      <p>{codeModes.find((one) => one.id === mode)?.text}</p>
      <p className="bubble-line">Greet people by name</p>
      <p>
        <b>Read</b> Greeting.swift
      </p>
      <pre aria-label="The change to Greeting.swift">
        <del>- let hello = &quot;Hello&quot;</del>
        {"\n"}
        <ins>+ let hello = &quot;Hello, \(name)&quot;</ins>
      </pre>
      <div aria-live="polite">
        {mode === "plan" ? (
          <p>In Plan it stops here and tells you what it would change.</p>
        ) : (
          <>
            {mode === "ask" && edit === "asked" ? (
              <div className="actions">
                <Button
                  className="h-11 rounded-full px-5 text-base"
                  onClick={() => setEdit("made")}
                >
                  Allow the edit
                </Button>
                <button type="button" className="pill" onClick={() => setEdit("refused")}>
                  Don’t
                </button>
              </div>
            ) : done ? (
              <p>
                Edited Greeting.swift.{" "}
                <button type="button" className="text" onClick={() => setEdit("refused")}>
                  Undo
                </button>
              </p>
            ) : (
              <p>Greeting.swift is as it was.</p>
            )}
            {done && (
              <>
                <p className="mt-3">
                  <b>Wants to run</b>
                </p>
                <pre>swift test</pre>
                {command === "asked" ? (
                  <div className="actions">
                    <Button
                      className="h-11 rounded-full px-5 text-base"
                      onClick={() => setCommand("allowed")}
                    >
                      Allow once
                    </Button>
                    <button type="button" className="pill" onClick={() => setCommand("refused")}>
                      Don’t run it
                    </button>
                  </div>
                ) : (
                  <p>
                    {command === "allowed"
                      ? "In the app it would run now, and you’d see what it prints. Nothing runs on this page."
                      : "Not run."}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function Code() {
  return (
    <div className="page narrow">
      <PageTitle
        lead={
          <>
            Abbey reads a project, changes its files and runs commands on your Mac, in the folders
            you choose. <Tag>Mac</Tag>
          </>
        }
      >
        Code
      </PageTitle>
      <Heading>How far it goes by itself</Heading>
      <Session />
      <p className="footnote">A made-up session, to show what each mode asks you.</p>
      <Heading tag="Helper not out yet">Set it up</Heading>
      <ol className="form steps">
        {steps.map(({ title, run, text }) => (
          <li key={title}>
            <span>
              <b>{title}</b>
              <code>{run}</code>
              <small>{text}</small>
            </span>
          </li>
        ))}
        <li>
          <span>
            <b>Pair with the token it shows</b>
            <small>Then choose the project and start a session.</small>
          </span>
        </li>
      </ol>
      <p className="footnote">The abbey command these steps use isn’t available to download yet.</p>
      <Heading>What to know</Heading>
      <Rows items={codeFacts} />
    </div>
  );
}
