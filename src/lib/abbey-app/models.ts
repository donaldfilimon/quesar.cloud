/** The Models page: the app's own names, order and words. */
export type SourceId =
  "own" | "device" | "cloud" | "claude" | "relay" | "server" | "nearby" | `provider:${string}`;

/** How far a message travels: this device, your network, or a service outside. */
export type Reach = 0 | 1 | 2;

export type Source = {
  id: SourceId;
  name: string;
  /** Who answers, then what that means for the message. */
  place: string;
  stays: string;
  reach: Reach;
  /** What it needs before it can answer. Nothing for the one that's ready from the start. */
  needs?: string;
  /** In the app, but not something anyone can turn on yet. */
  waiting?: string;
};

const away = "Messages leave this device";
const home = "Nothing leaves this device";

export const sources: Source[] = [
  {
    id: "own",
    name: "Abbey’s Own Engine",
    place: "Runs in Abbey",
    stays: home,
    reach: 0,
    needs: "a model you add or download",
  },
  {
    id: "device",
    name: "Apple On-Device",
    place: "Apple’s model on this device",
    stays: home,
    reach: 0,
  },
  {
    id: "cloud",
    name: "Private Cloud Compute",
    place: "Apple’s servers",
    stays: away,
    reach: 2,
    waiting: "Waiting for Apple’s permission",
  },
  {
    id: "claude",
    name: "Claude",
    place: "Anthropic’s servers",
    stays: away,
    reach: 2,
    needs: "your own API key",
  },
  {
    id: "relay",
    name: "Abbey Relay",
    place: "Your relay, then Anthropic",
    stays: away,
    reach: 2,
    needs: "its address and token",
  },
  {
    id: "server",
    name: "Local Server",
    place: "A model server you run",
    stays: "Stays on your network, unless its model is a cloud one",
    reach: 1,
    needs: "its address",
  },
  {
    id: "nearby",
    name: "Nearby Device",
    place: "Your nearby Apple device",
    stays: "Encrypted, on your network",
    reach: 1,
    needs: "a paired device",
  },
];

export const appleFacts = [
  {
    title: "Status",
    text: "Ready when Apple Intelligence is on. No download inside Abbey, no key, no account.",
  },
  { title: "Offline", text: "It works with no connection, and it can save memories itself." },
  {
    title: "Long answers",
    text: "Asked for something long, it plans the answer and writes it in parts.",
  },
  {
    title: "Details",
    text: "The app shows how much it can read at once, your language, and every language it knows.",
  },
];

export const ownModels = [
  { name: "Qwen3 0.6B", size: "About 1.5 GB", text: "Quick, and small enough to train." },
  {
    name: "Qwen3 1.7B",
    size: "About 4 GB",
    text: "Better answers. Needs a Mac or iPad with 16 GB.",
  },
  {
    name: "Qwen3.5 4B",
    size: "About 3 GB",
    text: "Mac only. The model the personas’ writing styles are made for. Needs 16 GB.",
  },
];

export type CatalogModel = {
  id: string;
  group: "Compact" | "Balanced" | "Large" | "Flagship";
  gigabytes: number;
  memory: number;
};

/** Models Abbey can ask an Ollama server to download, with the memory it recommends. */
export const catalog: CatalogModel[] = [
  { id: "llama3.2:3b", group: "Compact", gigabytes: 2.0, memory: 6 },
  { id: "qwen2.5:3b", group: "Compact", gigabytes: 1.9, memory: 6 },
  { id: "qwen3.5:4b", group: "Compact", gigabytes: 3.4, memory: 8 },
  { id: "gemma3:4b", group: "Compact", gigabytes: 3.3, memory: 8 },
  { id: "phi4-mini", group: "Compact", gigabytes: 2.5, memory: 8 },
  { id: "mistral:7b", group: "Balanced", gigabytes: 4.1, memory: 12 },
  { id: "deepseek-r1:7b", group: "Balanced", gigabytes: 4.7, memory: 12 },
  { id: "gemma4:12b", group: "Balanced", gigabytes: 7.7, memory: 16 },
  { id: "qwen3:14b", group: "Balanced", gigabytes: 9.3, memory: 16 },
  { id: "qwen3:30b-a3b", group: "Large", gigabytes: 18.6, memory: 24 },
  { id: "qwen2.5-coder:32b", group: "Large", gigabytes: 19.9, memory: 32 },
  { id: "deepseek-r1:32b", group: "Large", gigabytes: 19.9, memory: 32 },
  { id: "llama3.3:70b", group: "Flagship", gigabytes: 42.5, memory: 64 },
  { id: "qwen2.5:72b", group: "Flagship", gigabytes: 47.4, memory: 64 },
];

export const memorySizes = [8, 16, 32, 64] as const;
export const fits = (memory: number) => catalog.filter((model) => model.memory <= memory);

/** Without version numbers, which change more often than this page. */
export const claudeModels = [
  { id: "opus", name: "Opus", text: "A strong all-rounder, and the one Abbey starts with" },
  { id: "sonnet", name: "Sonnet", text: "Faster and cheaper" },
  { id: "haiku", name: "Haiku", text: "The fastest and cheapest" },
  { id: "fable", name: "Fable", text: "The most capable, slower and pricier" },
];

export const providers = [
  "OpenAI",
  "Google Gemini",
  "xAI",
  "Mistral",
  "Groq",
  "DeepSeek",
  "OpenRouter",
];

export const providerSource = (name: string): Source => ({
  id: `provider:${name}`,
  name,
  place: `${name}’s servers`,
  stays: away,
  reach: 2,
  needs: "your own API key",
});

export const sourceNamed = (id: SourceId): Source =>
  sources.find((source) => source.id === id) ?? providerSource(id.slice("provider:".length));

export const searchServices = [
  { id: "wikipedia", name: "Wikipedia", text: "Where it starts. No key." },
  { id: "brave", name: "Brave Search", text: "The whole web and news, with your own key." },
  { id: "searxng", name: "SearXNG", text: "A search server you run." },
];

export const sharedMemory = [
  { id: "off", name: "Off", text: "No model sees passages from your other chats." },
  { id: "mine", name: "Models on My Devices", text: "Only models that run on something you own." },
  { id: "any", name: "Any Model I Choose", text: "Outside services too." },
];

/** What Find AI on This Mac looks for. It lists what it finds and connects nothing. */
export const finds = {
  servers: [
    "Ollama",
    "MLX LM Server",
    "LM Studio",
    "Exo",
    "llama.cpp",
    "vLLM",
    "Jan",
    "OpenCode Server",
    "Abbey Relay",
  ],
  apps: [
    "Claude Code",
    "Claude Desktop",
    "OpenCode",
    "Codex",
    "Grok Build",
    "Cursor",
    "Gemini CLI",
  ],
};

/** What happens to a message, said under the choice. */
export function goes(source: Source): string {
  switch (source.id) {
    case "own":
      return "Your message stays on this device, inside Abbey.";
    case "device":
      return "Your message stays on this device.";
    case "cloud":
      return "Your message would go to Apple’s Private Cloud Compute.";
    case "claude":
      return "Your message leaves for Anthropic, under your own key.";
    case "relay":
      return "Your message goes to your relay, which sends it on to Anthropic.";
    case "server":
      return "Your message goes to the server you set up. It stays on your network, unless that server is on the internet or runs the model in the cloud.";
    case "nearby":
      return "Your message goes, encrypted, to a device you paired. If that device answers from a server, it goes there too.";
    default:
      return `Your message leaves for ${source.name}, under your own key.`;
  }
}
