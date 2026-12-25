"use client";

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SquarePenIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { appOnlyKinds, kinds, start } from "@/lib/abbey-app/artifacts";
import { newId, type ChatRecord } from "@/lib/abbey-app/demo";
import { projectStarts, type ProjectStart } from "@/lib/abbey-app/content";
import { ArtifactView } from "./artifact-views";
import { openLink } from "./open-link";
import { useDemo } from "./use-demo";
import { Actions, AddField, Heading, PageTitle, Rows } from "./parts";

function ChatRow({ record }: { record: ChatRecord }) {
  const { openChat, edit, putAway, projects } = useDemo();
  const { id, title, pinned, put, project, chat } = record;
  const asked = chat.messages.filter((message) => message.role === "user").length;
  const place = projects.find((one) => one.id === project)?.name;
  return (
    <li>
      <button
        type="button"
        className="open"
        onClick={() => {
          if (put) edit(id, { put: undefined });
          openChat(id);
        }}
      >
        <b>{title}</b>
        <small>
          {asked ? `${asked} ${asked === 1 ? "message" : "messages"}` : "No messages yet"}
          {place && ` in ${place}`}
        </small>
      </button>
      {put ? (
        <button
          type="button"
          className="icon"
          aria-label={`Put “${title}” back`}
          onClick={() => edit(id, { put: undefined })}
        >
          <ArchiveRestoreIcon />
        </button>
      ) : (
        <>
          <button
            type="button"
            className="icon"
            aria-label={pinned ? `Unpin “${title}”` : `Pin “${title}”`}
            onClick={() => edit(id, { pinned: !pinned })}
          >
            {pinned ? <PinOffIcon /> : <PinIcon />}
          </button>
          <button
            type="button"
            className="icon"
            aria-label={`Archive “${title}”`}
            onClick={() => putAway(id, "archived")}
          >
            <ArchiveIcon />
          </button>
          <button
            type="button"
            className="icon"
            aria-label={`Delete “${title}”`}
            onClick={() => putAway(id, "deleted")}
          >
            <Trash2Icon />
          </button>
        </>
      )}
    </li>
  );
}

export function Chats() {
  const { chats, newChat } = useDemo();
  const kept = chats.filter((one) => !one.temporary);
  const groups = [
    { title: "Pinned", list: kept.filter((one) => one.pinned && !one.put) },
    { title: "Recent", list: kept.filter((one) => !one.pinned && !one.put) },
    { title: "Archived", list: kept.filter((one) => one.put === "archived") },
    {
      title: "Recently Deleted",
      list: kept.filter((one) => one.put === "deleted"),
      note: "The app keeps a deleted chat for 30 days, then removes it for good.",
    },
  ];
  return (
    <div className="page narrow">
      <PageTitle lead="Every conversation you start here. In the app they’re saved on your device.">
        Chats
      </PageTitle>
      <Actions>
        <button type="button" className="pill" onClick={() => newChat()}>
          <SquarePenIcon /> New chat
        </button>
        <button
          type="button"
          className="pill"
          onClick={() => newChat({ temporary: true, title: "Temporary chat" })}
        >
          Temporary chat
        </button>
      </Actions>
      {groups
        .filter(({ list }) => list.length)
        .map(({ title, list, note }) => (
          <section key={title}>
            <Heading>{title}</Heading>
            <ul className="form items">
              {list.map((one) => (
                <ChatRow key={one.id} record={one} />
              ))}
            </ul>
            {note && <p className="footnote">{note}</p>}
          </section>
        ))}
    </div>
  );
}

export function TaskList({ project, label }: { project?: string; label: string }) {
  const { tasks, setTasks, addTask } = useDemo();
  const mine = tasks.filter((task) => (project ? task.project === project : true));
  return (
    <>
      <ul className="checks">
        {mine.map((task) => (
          <li key={task.id}>
            <label>
              <input
                type="checkbox"
                checked={task.done}
                onChange={() =>
                  setTasks(tasks.map((one) => (one === task ? { ...one, done: !one.done } : one)))
                }
              />
              <span>{task.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <AddField
        label={label}
        placeholder="Buy milk on Friday"
        onAdd={(text) => addTask(text, project)}
      />
    </>
  );
}

export function Projects() {
  const { projects, setProjects, addProject, chats, newChat, openChat } = useDemo();
  const [picked, setPicked] = useState<ProjectStart>(projectStarts[0]);
  return (
    <div className="page narrow">
      <PageTitle lead="Keep a goal’s instructions, chats, files and tasks together, so you don’t explain it again.">
        Projects
      </PageTitle>
      <Heading>New project</Heading>
      <div className="card">
        <p>Choose a starting point.</p>
        <Actions>
          {projectStarts.map((one) => (
            <button
              key={one.id}
              type="button"
              className="pill"
              aria-pressed={picked.id === one.id}
              onClick={() => setPicked(one)}
            >
              {one.name}
            </button>
          ))}
        </Actions>
        <p className="mt-4">{picked.asks}</p>
        <AddField
          label="Project name or goal"
          placeholder="Name it"
          action="Create"
          onAdd={(name) => void addProject(picked.id, name)}
        />
      </div>
      {projects.map((project) => {
        const its = chats.filter((chat) => chat.project === project.id && !chat.put);
        return (
          <section key={project.id}>
            <Heading>{project.name}</Heading>
            <div className="card">
              <label className="field">
                <span>Instructions, sent with every chat in this project</span>
                <textarea
                  value={project.instructions}
                  rows={3}
                  onChange={(event) =>
                    setProjects(
                      projects.map((one) =>
                        one.id === project.id ? { ...one, instructions: event.target.value } : one,
                      ),
                    )
                  }
                />
              </label>
              <h4>Tasks</h4>
              <TaskList project={project.id} label={`New task for ${project.name}`} />
              <h4>Chats</h4>
              <Actions>
                {its.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    className="pill"
                    onClick={() => openChat(chat.id)}
                  >
                    {chat.title}
                  </button>
                ))}
                <button
                  type="button"
                  className="pill"
                  onClick={() => newChat({ project: project.id })}
                >
                  <PlusIcon /> New chat here
                </button>
              </Actions>
            </div>
          </section>
        );
      })}
      <Heading>In the app</Heading>
      <Rows
        items={[
          { title: "Files", text: "Add files and links that every chat in the project can read." },
          {
            title: "Suggest Next Steps",
            text: "Your model reads where things stand and proposes tasks. You keep the ones you want.",
          },
          {
            title: "Decisions",
            text: "Write down what was decided and why, so you don’t decide it again.",
          },
        ]}
      />
    </div>
  );
}

export function Studio() {
  const { made, setMade, go, chats, openChat } = useDemo();
  const inChats = chats
    .filter((one) => !one.put && !one.temporary)
    .flatMap(({ id, title, chat }) =>
      chat.messages.flatMap((message) =>
        message.parts.flatMap((part) =>
          part.type === "data-artifact"
            ? [{ key: message.id, id, chat: title, name: part.data.title }]
            : [],
        ),
      ),
    );
  return (
    <div className="page">
      <PageTitle lead="Tools you ask for and then use. In the app, the model you choose writes them, and a change waits until you keep it. This page draws simple ones itself.">
        Studio
      </PageTitle>
      <div className="gallery">
        {kinds.map(({ kind, name, about }) => (
          <button
            key={kind}
            type="button"
            onClick={() => setMade([{ id: newId("made"), spec: start(kind) }, ...made])}
          >
            <b>{name}</b>
            <small>{about}</small>
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {made[0] ? `${made[0].spec.title} is ready below.` : ""}
      </p>
      {made.length > 0 && <Heading>Made here</Heading>}
      <div className="made-list">
        {made.map(({ id, spec }) => (
          <ArtifactView
            key={id}
            id={id}
            spec={spec}
            onDelete={() => setMade(made.filter((one) => one.id !== id))}
          />
        ))}
      </div>
      {inChats.length > 0 && (
        <>
          <Heading>Made in chats</Heading>
          <ul className="form items">
            {inChats.map((one) => (
              <li key={one.key}>
                <button type="button" className="open" onClick={() => openChat(one.id)}>
                  <b>{one.name}</b>
                  <small>In “{one.chat}”</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Heading>Only in the app</Heading>
      <Rows items={appOnlyKinds.map(({ name, about }) => ({ title: name, text: about }))} />
      <p className="footnote">
        These open on{" "}
        <a href="#canvas" onClick={(event) => openLink(event, () => go("canvas"))}>
          Canvas
        </a>
        .
      </p>
      <Heading>Once it’s made</Heading>
      <Rows
        items={[
          {
            title: "Change it by asking",
            text: "Say what’s different. You see the change first, then keep it or not.",
          },
          { title: "Go back", text: "Every version is kept, so nothing is lost by trying." },
          {
            title: "Put it where you’ll use it",
            text: "Pin it to Today, to the Mac’s menu bar, or as a widget. Export it, or import one.",
          },
        ]}
      />
    </div>
  );
}
