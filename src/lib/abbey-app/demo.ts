import { Chat } from "@ai-sdk/react";
import type { ArtifactSpec } from "./artifacts";
import { LocalTransport, type AbbeyMessage } from "./chat";
import type { ProjectStart } from "./content";
import type { PersonaId } from "./personas";

export type ChatRecord = {
  id: string;
  title: string;
  chat: Chat<AbbeyMessage>;
  pinned?: boolean;
  put?: "archived" | "deleted";
  temporary?: boolean;
  persona?: PersonaId;
  project?: string;
};

export type Fact = { id: string; text: string; from: string; confirmed: boolean; until?: string };
export type Task = { id: string; text: string; done: boolean; project?: string };
export type Project = { id: string; name: string; start: ProjectStart["id"]; instructions: string };
export type SavedLink = { id: string; name: string; host: string; url: string };
export type Made = { id: string; spec: ArtifactSpec };
let count = 0;
export const newId = (kind: string) => `${kind}-${++count}`;

export const startChat = (
  title = "New chat",
  messages: AbbeyMessage[] = [],
  id = newId("chat"),
) => {
  return {
    id,
    title,
    chat: new Chat<AbbeyMessage>({ id, transport: new LocalTransport(), messages }),
  } satisfies ChatRecord;
};

export const titleFrom = (text: string) => {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > 38
    ? `${line.slice(0, 36).trimEnd()}…`
    : line.charAt(0).toUpperCase() + line.slice(1);
};
