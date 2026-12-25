import { placeNamed, type PaneId } from "./places";
import type { PersonaId } from "./personas";

/** The chat's slash commands, with the app's own words for them. */
export const commands: { name: string; takes?: string; about: string; appOnly?: string }[] = [
  { name: "remember", takes: "fact", about: "Keep a fact in mind in every chat" },
  { name: "recall", about: "List what Abbey remembers" },
  { name: "forget", takes: "number", about: "Forget a fact from /recall" },
  { name: "persona", takes: "abbey, aviva, abi or auto", about: "Pin who answers" },
  { name: "task", takes: "what and when", about: "Add something to do" },
  { name: "done", takes: "words from the task", about: "Finish a task" },
  { name: "project", takes: "name", about: "File this chat in a project" },
  { name: "web", takes: "what to look for", about: "Search the web" },
  { name: "deep", takes: "question", about: "Start a Deep Search" },
  { name: "find", takes: "words", about: "Look through Abbey" },
  { name: "new", takes: "message", about: "Start a new chat" },
  { name: "temporary", about: "Start a chat that isn’t saved" },
  { name: "rename", takes: "new name", about: "Rename this chat" },
  { name: "pin", about: "Pin this chat" },
  { name: "unpin", about: "Unpin this chat" },
  { name: "archive", about: "Put this chat away" },
  { name: "open", takes: "page", about: "Open a page, such as /open memory" },
  { name: "dark", about: "Make it dark" },
  { name: "light", about: "Make it light" },
  { name: "clear", about: "Start this chat over" },
  { name: "help", about: "List these commands" },
  {
    name: "image",
    takes: "description",
    about: "Make a picture",
    appOnly: "In the app this makes a picture with Image Playground. A web page can’t.",
  },
  {
    name: "js",
    takes: "code",
    about: "Run JavaScript on the device",
    appOnly:
      "In the app this runs your script on the device and shows what it returns. This page doesn’t run code you type.",
  },
  {
    name: "interface",
    takes: "change",
    about: "Change how Abbey looks",
    appOnly:
      "In the app this changes the interface itself, from a sentence. Here, /dark and /light work.",
  },
  {
    name: "voice",
    about: "Talk instead of typing",
    appOnly: "Voice needs the app. Your speech becomes text on the device.",
  },
];

export type Command =
  | {
      does: "remember" | "task" | "done" | "project" | "web" | "deep" | "find" | "new" | "rename";
      words: string;
    }
  | {
      does:
        "recall" | "help" | "clear" | "temporary" | "pin" | "unpin" | "archive" | "dark" | "light";
    }
  | { does: "forget"; number: number }
  | { does: "persona"; persona: PersonaId | null }
  | { does: "open"; pane: PaneId }
  | { does: "say"; words: string };

const alike: Record<string, string> = {
  todo: "task",
  "to-do": "task",
  remind: "task",
  finish: "done",
  complete: "done",
  research: "deep",
  search: "find",
  memory: "recall",
  imagine: "image",
  draw: "image",
  javascript: "js",
  morph: "interface",
};

/** Null when it isn't a command. A command that can't be followed becomes words to say about it. */
export function parseCommand(message: string): Command | null {
  const [, typed, rest = ""] = message.trim().match(/^\/([\w-]+)(?:\s+([\s\S]+))?$/) ?? [];
  if (!typed) return null;
  const name = alike[typed.toLowerCase()] ?? typed.toLowerCase();
  const words = rest.trim();
  const command = commands.find((one) => one.name === name);
  if (!command) return { does: "say", words: `Unknown command /${typed}. Try /help.` };
  if (command.appOnly) return { does: "say", words: command.appOnly };
  if (command.takes && !words && name !== "new")
    return { does: "say", words: `Usage: /${name} <${command.takes}>` };
  switch (name) {
    case "remember":
    case "task":
    case "done":
    case "project":
    case "web":
    case "deep":
    case "find":
    case "new":
    case "rename":
      return { does: name, words };
    case "forget": {
      const number = Number(words);
      return Number.isInteger(number) && number > 0
        ? { does: "forget", number }
        : { does: "say", words: "Give the fact’s number from /recall." };
    }
    case "persona": {
      const persona = words.toLowerCase();
      if (persona === "auto") return { does: "persona", persona: null };
      return persona === "abbey" || persona === "aviva" || persona === "abi"
        ? { does: "persona", persona }
        : {
            does: "say",
            words: `There’s no built-in persona called “${words}”. To ask one of your own, start a message with its name.`,
          };
    }
    case "open": {
      const pane = placeNamed(words);
      return pane
        ? { does: "open", pane }
        : { does: "say", words: `There’s no page called “${words}”.` };
    }
    default:
      return {
        does: name as
          | "recall"
          | "help"
          | "clear"
          | "temporary"
          | "pin"
          | "unpin"
          | "archive"
          | "dark"
          | "light",
      };
  }
}
