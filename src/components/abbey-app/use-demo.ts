"use client";

import { useChat } from "@ai-sdk/react";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { openPane, paneInAddress, watchAddress } from "@/lib/abbey-app/address";
import type { ArtifactSpec } from "@/lib/abbey-app/artifacts";
import { opening, routeOf, textOf, type Sending } from "@/lib/abbey-app/chat";
import { commands, parseCommand, type Command } from "@/lib/abbey-app/commands";
import { projectStarts, type ProjectStart } from "@/lib/abbey-app/content";
import {
  newId,
  startChat,
  titleFrom,
  type ChatRecord,
  type Fact,
  type Made,
  type Project,
  type SavedLink,
  type Task,
} from "@/lib/abbey-app/demo";
import { sourceNamed, type Source, type SourceId } from "@/lib/abbey-app/models";
import type { OwnPersona } from "@/lib/abbey-app/personas";
import type { PaneId } from "@/lib/abbey-app/places";
import { route, type Route } from "@/lib/abbey-app/router";
import { applyTheme } from "@/lib/theme";

type WebSearch = { words: string; deep: boolean; asked: string };

/** Everything the pages share. It lives in this tab only and is gone when the tab closes. */
export function useStore() {
  // Each page has its own address, so Back works and a page can be linked to.
  const pane = useSyncExternalStore<PaneId>(watchAddress, paneInAddress, () => "today");
  const [query, setQuery] = useState("");
  const [web, setWeb] = useState<WebSearch>({ words: "", deep: false, asked: "" });
  const [draft, setDraft] = useState("What are the risks of moving our data next week?");

  const [chats, setChats] = useState<ChatRecord[]>(() => [
    startChat("Planning board", opening, "chat-first"),
  ]);
  const [currentId, setCurrentId] = useState("chat-first");
  const record = chats.find((one) => one.id === currentId) ?? chats[0]!;
  const { messages, status, sendMessage, setMessages } = useChat({ chat: record.chat });
  const busy = status === "submitted" || status === "streaming";

  const [facts, setFacts] = useState<Fact[]>([
    {
      id: "fact-a",
      text: "Prefers metric units",
      from: "You said so in a sample chat",
      confirmed: true,
    },
    {
      id: "fact-b",
      text: "Is planning a trip to Lisbon in March",
      from: "Noticed in a sample chat",
      confirmed: false,
    },
  ]);
  const [tasks, setTasks] = useState<Task[]>([
    { id: "task-a", text: "Send the invitations", done: false },
    { id: "task-b", text: "Set the date", done: true },
  ]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [links, setLinks] = useState<SavedLink[]>([]);
  const [made, setMade] = useState<Made[]>([]);
  /** Every version of each thing made, so it's as you left it when you come back to its chat. */
  const [versions, setVersions] = useState<Record<string, ArtifactSpec[]>>({});
  const saveVersions = (id: string, list: ArtifactSpec[]) =>
    setVersions((old) => ({ ...old, [id]: list }));
  const [ownPersonas, setOwnPersonas] = useState<OwnPersona[]>([]);

  const [modelId, setModelId] = useState<SourceId>("device");
  const [setUp, setSetUp] = useState<SourceId[]>(["device"]);
  const [opinions, setOpinions] = useState<SourceId[]>([]);
  const [allowed, setAllowed] = useState<SourceId[]>([]);
  /** A message waiting for a yes before it goes to an outside service. */
  const [waiting, setWaiting] = useState<{ text: string; service: Source } | null>(null);
  const model = sourceNamed(modelId);
  const ready = setUp.map(sourceNamed);

  const go = openPane;

  const connect = (id: SourceId) => setSetUp((old) => (old.includes(id) ? old : [...old, id]));
  const choose = (id: SourceId) => {
    connect(id);
    setModelId(id);
    setOpinions((old) => old.filter((other) => other !== id));
  };

  const edit = (id: string, part: Partial<ChatRecord>) =>
    setChats((old) => old.map((one) => (one.id === id ? { ...one, ...part } : one)));

  const openChat = (id: string) => {
    setWaiting(null);
    setCurrentId(id);
    go("chat");
  };

  const newChat = (part: Partial<ChatRecord> = {}) => {
    const next = { ...startChat(), ...part };
    setChats((old) => [next, ...old]);
    openChat(next.id);
    return next;
  };

  /** Moves a chat out of the list. The one on screen makes way for a new one. */
  const putAway = (id: string, put: ChatRecord["put"]) => {
    edit(id, { put, pinned: false });
    if (id !== record.id) return;
    const next = startChat();
    setChats((old) => [next, ...old]);
    setCurrentId(next.id);
  };

  const whoAnswers = (text: string, asked: ChatRecord): Route =>
    route(text, {
      own: ownPersonas,
      pinned: asked.persona,
      previous: routeOf(
        [...asked.chat.messages]
          .reverse()
          .find((message) => message.role === "assistant" && routeOf(message)),
      ),
    });

  const deliver = (text: string, to: ChatRecord) => {
    if (!to.chat.messages.length && to.title === "New chat")
      edit(to.id, { title: titleFrom(text) });
    const sending: Sending = { route: whoAnswers(text, to), model: model.name };
    void (to.id === record.id ? sendMessage : to.chat.sendMessage)({ text }, { body: sending });
    setDraft("");
    go("chat");
  };

  /** Sends, unless a service outside your network hasn't been allowed yet. */
  const send = (text: string, to: ChatRecord, yes: SourceId[]) => {
    const service = [model, ...opinions.map(sourceNamed)].find(
      (source) => source.reach === 2 && !yes.includes(source.id),
    );
    if (service) {
      setWaiting({ text, service });
      go("chat");
    } else {
      setWaiting(null);
      deliver(text, to);
    }
  };

  const addTask = (text: string, project?: string) => {
    if (text.trim())
      setTasks((old) => [...old, { id: newId("task"), text: text.trim(), done: false, project }]);
  };

  const addFact = (text: string) => {
    if (text.trim())
      setFacts((old) => [
        ...old,
        { id: newId("fact"), text: text.trim(), from: "You added it", confirmed: true },
      ]);
  };

  const addProject = (start: ProjectStart["id"], name: string) => {
    const from = projectStarts.find((one) => one.id === start) ?? projectStarts[0];
    const project: Project = {
      id: newId("project"),
      name: name.trim() || `${from.name} project`,
      start,
      instructions: from.instructions,
    };
    setProjects((old) => [project, ...old]);
    setTasks((old) => [
      ...old,
      ...from.tasks.map((text) => ({ id: newId("task"), text, done: false, project: project.id })),
    ]);
    return project;
  };

  const follow = (typed: string, command: Command) => {
    const say = (words: string) => {
      setMessages([
        ...messages,
        { id: newId("ask"), role: "user", parts: [{ type: "text", text: typed }] },
        { id: newId("note"), role: "assistant", parts: [{ type: "data-note", data: words }] },
      ]);
      if (record.title === "New chat") edit(record.id, { title: titleFrom(typed) });
      setDraft("");
      go("chat");
    };
    switch (command.does) {
      case "say":
        return say(command.words);
      case "help":
        return say(
          commands
            .map(({ name, takes, about }) => `/${name}${takes ? ` <${takes}>` : ""}: ${about}`)
            .join("\n"),
        );
      case "remember":
        addFact(command.words);
        return say(
          `Abbey will remember “${command.words}”. You can change or delete it in Memory.`,
        );
      case "recall":
        return say(
          facts.length
            ? facts
                .map(
                  (fact, at) => `${at + 1}. ${fact.text}${fact.confirmed ? "" : " (to confirm)"}`,
                )
                .join("\n")
            : "Nothing is remembered yet.",
        );
      case "forget": {
        const fact = facts[command.number - 1];
        if (!fact) return say(`There’s no fact number ${command.number}.`);
        setFacts(facts.filter((one) => one !== fact));
        return say(`Forgotten: “${fact.text}”.`);
      }
      case "persona":
        edit(record.id, { persona: command.persona ?? undefined });
        return say(
          command.persona
            ? `${command.persona.charAt(0).toUpperCase()}${command.persona.slice(1)} answers in this chat now.`
            : "Nobody is pinned. Abbey chooses who answers.",
        );
      case "task":
        addTask(command.words, record.project);
        return say(`Added to your tasks: “${command.words}”.`);
      case "done": {
        const task = tasks.find(
          (one) => !one.done && one.text.toLowerCase().includes(command.words.toLowerCase()),
        );
        if (!task) return say(`No open task matches “${command.words}”.`);
        setTasks(tasks.map((one) => (one === task ? { ...one, done: true } : one)));
        return say(`Finished: “${task.text}”.`);
      }
      case "project": {
        const project =
          projects.find((one) => one.name.toLowerCase() === command.words.toLowerCase()) ??
          addProject("personal", command.words);
        edit(record.id, { project: project.id });
        return say(`This chat is in “${project.name}” now.`);
      }
      case "rename":
        say(`Renamed to “${command.words.slice(0, 60)}”.`);
        return edit(record.id, { title: command.words.slice(0, 60) });
      case "pin":
        edit(record.id, { pinned: true });
        return say("Pinned to the top of your chats.");
      case "unpin":
        edit(record.id, { pinned: false });
        return say("Unpinned.");
      case "dark":
      case "light":
        applyTheme(command.does);
        return say(`It’s ${command.does} now.`);
      case "clear":
        setMessages([]);
        setDraft("");
        return go("chat");
      case "archive":
        putAway(record.id, "archived");
        setDraft("");
        return go("chats");
      case "temporary":
        newChat({ temporary: true, title: "Temporary chat" });
        return setDraft("");
      case "new": {
        const next = newChat();
        setDraft("");
        if (command.words) send(command.words, next, allowed);
        return;
      }
      case "find":
        setQuery(command.words);
        setDraft("");
        return go("features");
      case "web":
      case "deep":
        setWeb({ words: command.words, deep: command.does === "deep", asked: command.words });
        setDraft("");
        return go("web");
      case "open":
        setDraft("");
        return go(command.pane);
    }
  };

  const ask = (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    const command = parseCommand(message);
    if (command) follow(message, command);
    else send(message, record, allowed);
  };

  const allow = () => {
    if (!waiting) return;
    const yes = [...allowed, waiting.service.id];
    setAllowed(yes);
    send(waiting.text, record, yes);
  };

  const last = textOf([...messages].reverse().find((message) => message.role === "user"));
  const currentText = draft.trim() ? draft : last;

  return {
    pane,
    go,
    query,
    setQuery,
    web,
    setWeb,
    draft,
    setDraft,
    chats,
    record,
    messages,
    busy,
    openChat,
    newChat,
    putAway,
    edit,
    ask,
    current: whoAnswers(currentText, record),
    currentText,
    facts,
    setFacts,
    addFact,
    tasks,
    setTasks,
    addTask,
    projects,
    setProjects,
    addProject,
    links,
    setLinks,
    made,
    setMade,
    versions,
    saveVersions,
    ownPersonas,
    setOwnPersonas,
    model,
    choose,
    connect,
    setUp,
    setSetUp,
    ready,
    opinions,
    setOpinions,
    allowed,
    setAllowed,
    waiting,
    setWaiting,
    allow,
  };
}

export const DemoContext = createContext<ReturnType<typeof useStore> | null>(null);

export function useDemo() {
  const demo = useContext(DemoContext);
  if (!demo) throw new Error("useDemo must be used inside DemoProvider");
  return demo;
}
