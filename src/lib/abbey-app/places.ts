/** Every place in the app's sidebar, in the app's order, and the page's own two at the end. */
export type PaneId =
  | "today"
  | "chat"
  | "web"
  | "canvas"
  | "code"
  | "chats"
  | "projects"
  | "studio"
  | "memory"
  | "links"
  | "personas"
  | "agents"
  | "automations"
  | "research"
  | "models"
  | "compute"
  | "privacy"
  | "features"
  | "beta";

export type Color =
  | "blue"
  | "teal"
  | "orange"
  | "purple"
  | "indigo"
  | "pink"
  | "gray"
  | "yellow"
  | "brown"
  | "green"
  | "cyan"
  | "mint";

export type Place = { id: PaneId; name: string; color: Color; about: string; mark?: string };

/** The four large buttons under New Chat. */
export const tiles: Place[] = [
  { id: "web", name: "Web", color: "teal", about: "Search the web, with sources" },
  { id: "today", name: "Today", color: "orange", about: "What’s on, and a box to ask from" },
  {
    id: "canvas",
    name: "Canvas",
    color: "purple",
    about: "Design screens, 3D scenes and workflows",
  },
  {
    id: "code",
    name: "Code",
    color: "indigo",
    about: "Work on a project with an agent",
    mark: "Mac",
  },
];

export const placeGroups: { title: string; places: Place[] }[] = [
  {
    title: "Work",
    places: [
      {
        id: "chats",
        name: "Chats",
        color: "blue",
        about: "Every conversation, pinned and archived ones too",
      },
      {
        id: "projects",
        name: "Projects",
        color: "indigo",
        about: "A goal with its chats, files and tasks",
      },
      { id: "studio", name: "Studio", color: "pink", about: "The things you’ve made" },
    ],
  },
  {
    title: "Library",
    places: [
      { id: "memory", name: "Memory", color: "purple", about: "What Abbey remembers, and why" },
      { id: "links", name: "Links", color: "teal", about: "The apps and sites you use" },
      { id: "personas", name: "Personas", color: "green", about: "Abbey, Aviva, Abi and your own" },
    ],
  },
  {
    title: "System",
    places: [
      {
        id: "agents",
        name: "Agents",
        color: "gray",
        about: "Ask an agent on your Mac to study a project",
        mark: "Relay",
      },
      {
        id: "automations",
        name: "Automations",
        color: "yellow",
        about: "The same job, on a schedule",
        mark: "Relay",
      },
      {
        id: "research",
        name: "Research",
        color: "brown",
        about: "A big question, a written report",
        mark: "Relay",
      },
      { id: "models", name: "Models", color: "cyan", about: "Where answers come from" },
      { id: "compute", name: "Compute", color: "mint", about: "Use a nearby Mac’s models" },
      {
        id: "privacy",
        name: "Privacy",
        color: "blue",
        about: "What goes where, and how to stop it",
      },
    ],
  },
];

export const features: Place = {
  id: "features",
  name: "All of Abbey",
  color: "gray",
  about: "Everything else, and what a web page can’t do",
};

export const places: Place[] = [...tiles, ...placeGroups.flatMap((group) => group.places)];

export const paneIds: readonly PaneId[] = [
  "chat",
  ...places.map((place) => place.id),
  "features",
  "beta",
];

/** What each mark beside a name means. */
export const marks: Record<string, string> = {
  Mac: "Only in the Mac app",
  Relay: "Needs Abbey Relay, a server you run",
};

const other: Record<string, PaneId> = {
  search: "web",
  internet: "web",
  artifacts: "studio",
  tools: "studio",
  persona: "personas",
  model: "models",
  facts: "memory",
  training: "compute",
  design: "canvas",
  workflows: "canvas",
  settings: "privacy",
  testflight: "beta",
  chats: "chats",
};

/** The page `/open memory` means. */
export function placeNamed(words: string): PaneId | null {
  const name = words
    .trim()
    .toLowerCase()
    .replace(/^(?:my|the)\s+/, "");
  return places.find((place) => place.name.toLowerCase() === name)?.id ?? other[name] ?? null;
}
