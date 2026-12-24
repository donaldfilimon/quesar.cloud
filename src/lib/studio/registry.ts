/**
 * What a generated interface may contain. An interface is data, never code: the
 * renderer knows only the component types in `./documents`, and these registries are
 * the only data it can read and the only actions it can offer. Labels come from here,
 * not from the document, so generated text cannot misname a figure or an action.
 * The Rust server holds the same lists, and its tests compare them with this file.
 */
import type { ActionId, AgentTool, FeedSource, MetricSource } from "@/lib/api/generated";

export const METRIC_SOURCES = {
  "conversations.count": "Saved conversations",
  "exchanges.count": "Audited exchanges",
  "artifacts.count": "Artifacts",
  "agents.count": "Agents",
  "notes.count": "Field notes",
} as const satisfies Record<MetricSource, string>;

export const FEED_SOURCES = {
  "conversations.recent": "Recent conversations",
  "artifacts.recent": "Recent artifacts",
  "notes.recent": "Recent field notes",
} as const satisfies Record<FeedSource, string>;

/** Every action only navigates inside this site; none changes data. */
export const ACTIONS = {
  "open.desk": { label: "Open the desk", to: "/dashboard" },
  "open.console": { label: "Open the console", to: "/console" },
  "open.studio": { label: "Open the studio", to: "/studio" },
  "open.docs": { label: "Read the docs", to: "/docs" },
  "open.research": { label: "Browse research", to: "/research" },
  "open.architecture": { label: "Explore the architecture", to: "/architecture" },
} as const satisfies Record<ActionId, { label: string; to: string }>;

export const AGENT_TOOLS = {
  searchCatalog: "Search this site's public architecture catalog",
} as const satisfies Record<AgentTool, string>;
export const AGENT_TOOL_IDS = Object.keys(AGENT_TOOLS) as AgentTool[];
