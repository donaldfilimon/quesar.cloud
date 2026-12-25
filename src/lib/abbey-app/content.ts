import { appOnlyKinds, kinds } from "./artifacts";
import {
  appleFacts,
  catalog,
  claudeModels,
  ownModels,
  providers,
  searchServices,
  sharedMemory,
  sources,
} from "./models";
import { personaOrder, personas } from "./personas";
import { places, type PaneId } from "./places";

export type Item = { title: string; text: string };

export const personaExtras: Item[] = [
  {
    title: "Give each one a model",
    text: "Abbey can answer on your device while Abi uses Claude.",
  },
  {
    title: "Pin one to a chat",
    text: "Type /persona aviva and she answers everything there until you type /persona auto.",
  },
  {
    title: "Train a router",
    text: "Show Abbey who should have answered, and a small model trained on your device can pick from then on.",
  },
];

export const projectStarts = [
  {
    id: "software",
    name: "Software",
    asks: "What should the software do?",
    instructions:
      "This is a software project. Ask which language and platform before writing code, and say what you haven’t tested.",
    tasks: [
      "Write down what it must do",
      "Choose the platform and tools",
      "Build the smallest version that works",
    ],
  },
  {
    id: "research",
    name: "Research",
    asks: "What question are you answering?",
    instructions:
      "This is a research project. Say where each fact comes from, and say plainly what is uncertain.",
    tasks: [
      "Write the question in one sentence",
      "Collect sources",
      "Summarize what they agree on",
    ],
  },
  {
    id: "writing",
    name: "Writing",
    asks: "What are you writing, and for whom?",
    instructions:
      "This is a writing project. Keep my voice. Suggest changes and explain them rather than rewriting everything.",
    tasks: ["Note the audience and the point", "Outline the sections", "Write a first draft"],
  },
  {
    id: "personal",
    name: "Personal",
    asks: "What do you want to get done?",
    instructions:
      "This is a personal project. Keep answers practical and short, with a clear next step.",
    tasks: ["Decide what done looks like", "List what you need", "Pick the first small step"],
  },
] as const;

export type ProjectStart = (typeof projectStarts)[number];

/** What the three pages that need Abbey Relay say before it's set up. */
export type Intro = { title: string; summary: string; points: Item[]; examples: string[] };

export const intros: Record<"agents" | "automations" | "research", Intro> = {
  agents: {
    title: "Coding Agents",
    summary: "Ask an agent on your Mac to study a project and report back.",
    points: [
      { title: "Read-only", text: "Agents look and report. They never change your files." },
      { title: "Your folders only", text: "The relay limits them to the folders you allow." },
      {
        title: "Your accounts",
        text: "Claude Code, Codex, Grok Build, OpenCode, Cursor Agent and Gemini CLI, whichever you have signed in to.",
      },
    ],
    examples: [
      "Explain how sign-in works in this project",
      "Find why the tests are slow",
      "Review the last week of changes for bugs",
    ],
  },
  automations: {
    title: "Automations",
    summary: "Have Abbey do the same job on a schedule, without you asking.",
    points: [
      { title: "Any schedule", text: "Daily, weekly or a cron line of your own." },
      { title: "Spend cap", text: "Each task stops at the budget you set." },
      {
        title: "Runs without your phone",
        text: "The relay runs it while your devices are asleep.",
      },
    ],
    examples: [
      "Every morning, brief me on AI news",
      "On Fridays, summarize what changed in Swift",
      "Check a product page for a price drop",
    ],
  },
  research: {
    title: "Deep Research",
    summary: "Hand over a big question and get a written report with sources.",
    points: [
      {
        title: "Works in the background",
        text: "Close the app, and you’re alerted when the report is ready.",
      },
      { title: "Sources included", text: "Reports cite where each claim came from." },
      { title: "Spend cap", text: "You set the most a question may cost." },
    ],
    examples: [
      "Compare three ways to sync data offline-first",
      "What changed in App Store review this year?",
      "Is a heat pump worth it for my house?",
    ],
  },
};

export const relaySteps = [
  "Run Abbey Relay on your Mac.",
  "Give it a token, and reach it over HTTPS from your other devices.",
  "In Models, choose Abbey Relay and paste the address and token.",
];

export const webServices = [
  { id: "encyclopedia", name: "Wikipedia", about: "Encyclopedia" },
  { id: "papers", name: "OpenAlex", about: "Research papers" },
  { id: "answers", name: "Stack Overflow", about: "Programming Q&A" },
  { id: "discussions", name: "Hacker News", about: "Tech discussions" },
  { id: "code", name: "GitHub", about: "Code projects" },
  { id: "books", name: "Open Library", about: "Books" },
] as const;

export const canvasStarts = [
  {
    title: "App screens and 3D scenes",
    note: "Design by hand or by asking, preview it, and take the SwiftUI or a USD file with you.",
    items: [
      { title: "Blank iPhone", text: "One empty screen." },
      { title: "Sign In", text: "A title, two fields and a button." },
      { title: "Home and Detail", text: "A list with tabs, beside the screen it opens." },
      { title: "Linked Screens", text: "Three screens that open each other in Preview." },
      { title: "Music Player", text: "Controls over a moving Metal fill." },
      { title: "3D Product Page", text: "A phone screen with a 3D view to turn." },
      { title: "Solar System", text: "A 3D scene of its own, with planets in orbit." },
    ],
  },
  {
    title: "Workflows",
    note: "Cards that pass their words along: notes, sources, scripts, AI steps and tools.",
    items: [
      {
        title: "Brainstorm to Action Board",
        text: "Notes and a guide, then an AI step, then a planning board.",
      },
      {
        title: "Research Synthesis",
        text: "Sources and notes, summarized and critiqued into a table.",
      },
      { title: "Triage and Route", text: "Sorts an idea and sends it down the right branch." },
      { title: "Best of Three Answers", text: "One question, three takes, one combined answer." },
    ],
  },
  {
    title: "Web pages",
    note: "HTML with its code beside it. Pages are tried out before they’re shown.",
    items: [
      { title: "Landing Page", text: "A headline, three points, prices and questions." },
      {
        title: "Dashboard",
        text: "Figures, a line chart, bars and a table, from one list of numbers.",
      },
      { title: "Small App", text: "A to-do list with a focus timer." },
      { title: "Slideshow", text: "Five slides, moved with the arrow keys or a swipe." },
      { title: "Game", text: "Catch what falls, with a score and three lives." },
      { title: "3D Page", text: "A solid shape lit in 3D, to drag around." },
    ],
  },
];

export const codeModes = [
  { id: "plan", name: "Plan", text: "Reads and searches. Changes nothing and runs nothing." },
  {
    id: "ask",
    name: "Ask First",
    text: "Shows each edit as a diff, and each command whole, and waits for you.",
  },
  {
    id: "accept",
    name: "Accept Edits",
    text: "Edits files by itself, with undo. It still asks before a command.",
  },
] as const;

export type CodeMode = (typeof codeModes)[number]["id"];

export const codeFacts: Item[] = [
  {
    title: "Only folders you allow",
    text: "A folder is added in Terminal, never by the app. A command you allow starts there, but can reach anything your account can.",
  },
  {
    title: "Any model that can use tools",
    text: "Yours, Claude or another provider, or an agent you’ve signed in to.",
  },
  {
    title: "Changes, files, terminal",
    text: "Review what changed, comment on it, commit it. Nothing is pushed.",
  },
  {
    title: "Kept on this Mac",
    text: "What you ask and what Abbey does stays in the session’s history here.",
  },
];

export const computeFacts: Item[] = [
  {
    title: "Nearby models",
    text: "Choose a model on one Mac and stream its replies to a paired iPhone, iPad or Mac.",
  },
  {
    title: "Training Lab",
    text: "Teach a small router who should answer, from your own examples, and copy it to a paired device.",
  },
  {
    title: "Downloads",
    text: "Let a paired device ask your Mac to download a model that fits its memory. Off until you allow it.",
  },
  {
    title: "Your keys stay put",
    text: "Prompts and attachments go to the device you chose. Cloud API keys never do.",
  },
];

export const privacyFacts: Item[] = [
  {
    title: "What a model receives",
    text: "The chat so far, its attachments, your saved facts, and the instructions, files and open tasks of the chat’s project. A web search you ask for also sends the search out.",
  },
  {
    title: "Asking first",
    text: "Abbey asks before the first message to each outside service, and again if its address changes. You can turn each one off later.",
  },
  {
    title: "Where your chats are kept",
    text: "On your device, and in your own private iCloud when iCloud Sync is on and working.",
  },
  {
    title: "If a model can’t answer",
    text: "Abbey says so. It doesn’t send your message somewhere further away without you.",
  },
  { title: "Keys", text: "In the Keychain on your device. They don’t sync." },
  {
    title: "Deleting",
    text: "A deleted chat stays in Recently Deleted for 30 days. Export or delete your data by kind on this page of the app.",
  },
  {
    title: "Report a Problem",
    text: "It’s an email you read first. Nothing is sent until you send it.",
  },
];

export type FeatureIcon =
  | "voice"
  | "files"
  | "pictures"
  | "widgets"
  | "temporary"
  | "lock"
  | "edit"
  | "look"
  | "quick"
  | "connectors"
  | "workspaces"
  | "calendar"
  | "pin"
  | "opinions";

export const features: (Item & { icon: FeatureIcon; mark?: string })[] = [
  {
    icon: "voice",
    title: "Voice",
    text: "Talk hands-free and interrupt whenever you like. Your speech becomes text on the device. Turn on the camera or share your screen to show Abbey what you mean.",
  },
  {
    icon: "edit",
    title: "Edit, branch, try again",
    text: "Change a message you sent, go back to an earlier answer, or carry on in a new chat from any point.",
  },
  {
    icon: "files",
    title: "Files and photos",
    text: "Abbey looks only in folders you add, and in Photos if you allow it. It shows you each change first and waits for your yes.",
  },
  {
    icon: "pictures",
    title: "Pictures",
    text: "On a Mac, Abbey can make pictures itself with a model you download. On iPhone and iPad it uses Apple’s Image Playground, which may use Apple’s servers.",
  },
  {
    icon: "opinions",
    title: "Second opinions",
    text: "Have Abbey, Aviva and Abi, or other models you’ve set up, weigh in before the one that replies. Voice chats skip it.",
  },
  {
    icon: "connectors",
    title: "Connectors",
    text: "Add tool servers and use their tools in a chat by typing $.",
  },
  {
    icon: "calendar",
    title: "Calendar and tasks",
    text: "Your calendar is read on the device and never sent to a model. Add a task by typing it, date and all.",
  },
  {
    icon: "workspaces",
    title: "Workspaces",
    text: "Lay the app out for what you’re doing: Today, Companion, Engineering, Research, Creative, Focus, Memory or Operations.",
  },
  {
    icon: "look",
    title: "Change it by asking",
    text: "Say “make it dark” or “put my tasks first”, and the interface changes. Nothing changes until you keep it.",
  },
  {
    icon: "widgets",
    title: "Widgets, Siri and sharing",
    text: "Start a chat from the Home Screen, Control Center or Siri. On iPhone and iPad, summarize a page from the share sheet.",
  },
  {
    icon: "quick",
    title: "Quick Ask and floating Abbey",
    text: "On a Mac, ask from anywhere without opening the window.",
    mark: "Mac",
  },
  {
    icon: "pin",
    title: "Keep things close",
    text: "Pin something you made to Today or the Mac’s menu bar, or as a widget.",
  },
  {
    icon: "temporary",
    title: "Temporary chats",
    text: "Not saved to your history, memory or iCloud. The model that answers still sees what you write.",
  },
  {
    icon: "lock",
    title: "App lock",
    text: "Ask for Face ID or a passcode whenever you come back to Abbey on iPhone and iPad.",
  },
];

/** Said plainly on the page: the parts of Abbey a website has no way to do. */
export const cannot: Item[] = [
  {
    title: "Real answers",
    text: "There’s no model behind this page. Replies say who would answer and where your words would go.",
  },
  {
    title: "Models on your device",
    text: "Apple Intelligence and Abbey’s own engine run only in the app.",
  },
  {
    title: "Your other devices",
    text: "Pairing, finding AI on your Mac, and Code on real folders need the app. The ones here are pretend, and say so.",
  },
  { title: "Hearing and seeing", text: "Voice, the camera, screen sharing and pictures." },
  {
    title: "The rest of your device",
    text: "Widgets, Siri, Photos, Calendar, the Keychain, app lock and iCloud.",
  },
  {
    title: "Keeping things",
    text: "What you make or type here is gone when you close the page. The app saves it.",
  },
];

/** In the app, with a catch. */
export const unfinished: Item[] = [
  {
    title: "Private Cloud Compute",
    text: "In Models, but Apple hasn’t given Abbey permission to use it yet.",
  },
  { title: "iCloud sync", text: "May not work yet in the beta. Export anything you want to keep." },
  {
    title: "Agents, Automations and Research",
    text: "Built, but only useful once you run your own Abbey Relay.",
  },
  {
    title: "Code",
    text: "Needs a small Mac helper called abbey, which isn’t available to download yet.",
  },
];

export const needs: Item[] = [
  { title: "iPhone and iPad", text: "iOS 27 or iPadOS 27" },
  { title: "Mac", text: "macOS 27" },
  {
    title: "To start without a key",
    text: "Apple Intelligence turned on, or a model you download into Abbey",
  },
  { title: "Price", text: "Free. A paid service you connect, such as Claude, bills you itself." },
  {
    title: "Account",
    text: "None. Sign in with Apple is optional, unlocks nothing, and stays on your device.",
  },
];

type Found = Item & { pane: PaneId };

const on = (pane: PaneId, items: readonly Item[]): Found[] =>
  items.map(({ title, text }) => ({ title, text, pane }));

const everything: Found[] = [
  ...places.map(({ id, name, about }) => ({ title: name, text: about, pane: id })),
  ...on(
    "personas",
    personaOrder.map((id) => ({
      title: personas[id].name,
      text: `${personas[id].tagline}. ${personas[id].strengths.join(", ")}.`,
    })),
  ),
  ...on("personas", personaExtras),
  ...on(
    "models",
    sources.map(({ name, place, stays, waiting }) => ({
      title: name,
      text: waiting ? `${place}. ${waiting}` : `${place}. ${stays}`,
    })),
  ),
  ...on("models", appleFacts),
  ...on(
    "models",
    ownModels.map(({ name, size, text }) => ({ title: name, text: `${size}. ${text}` })),
  ),
  ...on(
    "models",
    catalog.map(({ id, group, gigabytes, memory }) => ({
      title: id,
      text: `${group}, ${gigabytes} GB, for ${memory} GB of memory and up, on an Ollama server`,
    })),
  ),
  ...on(
    "models",
    claudeModels.map(({ name, text }) => ({ title: `Claude ${name}`, text })),
  ),
  ...on(
    "models",
    providers.map((name) => ({ title: name, text: "With your own API key" })),
  ),
  ...on(
    "models",
    searchServices.map(({ name, text }) => ({ title: `${name} for web search`, text })),
  ),
  ...on(
    "models",
    sharedMemory.map(({ name, text }) => ({ title: `Remember Other Chats: ${name}`, text })),
  ),
  ...on(
    "studio",
    [...kinds, ...appOnlyKinds].map(({ name, about }) => ({ title: name, text: about })),
  ),
  ...canvasStarts.flatMap(({ items }) => on("canvas", items)),
  ...on(
    "projects",
    projectStarts.map(({ name, asks }) => ({ title: `${name} project`, text: asks })),
  ),
  ...on("agents", intros.agents.points),
  ...on("automations", intros.automations.points),
  ...on("research", intros.research.points),
  ...on("code", [...codeModes.map(({ name, text }) => ({ title: name, text })), ...codeFacts]),
  ...on("compute", computeFacts),
  ...on(
    "web",
    webServices.map(({ name, about }) => ({ title: name, text: about })),
  ),
  ...on("privacy", privacyFacts),
  ...on("features", [...unfinished, ...cannot]),
  ...on("beta", needs),
];

/** What the search field finds. Every word has to match, and matches in a title come first. */
export function search(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ({ title, text }: Item) => {
    const all = `${title} ${text}`.toLowerCase();
    return words.every((word) => all.includes(word));
  };
  const inTitle = ({ title }: Item) => words.some((word) => title.toLowerCase().includes(word));
  const elsewhere = words.length ? everything.filter(matches) : [];
  return {
    features: features.filter(matches),
    elsewhere: [...elsewhere.filter(inTitle), ...elsewhere.filter((item) => !inTitle(item))],
  };
}
