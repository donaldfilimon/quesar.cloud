/** Contracts for studio documents. The server parses every write and every read with these. */
import { z } from "zod";
import { ACTION_IDS, AGENT_TOOL_IDS, FEED_IDS, METRIC_IDS } from "./registry";

export const DOCUMENT_KINDS = ["agent", "interface", "artifact", "project", "experiment"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

const MAX_DEPTH = 4;
const MAX_NODES = 60;

export type InterfaceNode =
  | { type: "stack"; children: InterfaceNode[] }
  | { type: "grid"; columns: 2 | 3; children: InterfaceNode[] }
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "callout"; tone: "info" | "warning"; text: string }
  | { type: "list"; items: string[] }
  | { type: "metric"; source: (typeof METRIC_IDS)[number] }
  | { type: "feed"; source: (typeof FEED_IDS)[number]; limit: number }
  | { type: "action"; action: (typeof ACTION_IDS)[number] };

const line = (max: number) => z.string().trim().min(1).max(max);

const nodeSchema: z.ZodType<InterfaceNode> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("stack"), children: z.array(nodeSchema).max(20) }),
    z.strictObject({
      type: z.literal("grid"),
      columns: z.union([z.literal(2), z.literal(3)]),
      children: z.array(nodeSchema).max(12),
    }),
    z.strictObject({ type: z.literal("heading"), text: line(120) }),
    z.strictObject({ type: z.literal("text"), text: line(2000) }),
    z.strictObject({
      type: z.literal("callout"),
      tone: z.enum(["info", "warning"]),
      text: line(600),
    }),
    z.strictObject({ type: z.literal("list"), items: z.array(line(300)).min(1).max(20) }),
    z.strictObject({ type: z.literal("metric"), source: z.enum(METRIC_IDS) }),
    z.strictObject({
      type: z.literal("feed"),
      source: z.enum(FEED_IDS),
      limit: z.number().int().min(1).max(10),
    }),
    z.strictObject({ type: z.literal("action"), action: z.enum(ACTION_IDS) }),
  ]),
);

function measure(nodes: InterfaceNode[], depth = 1): { count: number; depth: number } {
  let count = nodes.length;
  let deepest = depth;
  for (const node of nodes) {
    if (!("children" in node)) continue;
    const inner = measure(node.children, depth + 1);
    count += inner.count;
    deepest = Math.max(deepest, inner.depth);
  }
  return { count, depth: deepest };
}

export const interfaceSchema = z.strictObject({
  schemaVersion: z.literal(1),
  title: line(120),
  root: z
    .array(nodeSchema)
    .min(1)
    .max(30)
    .refine((nodes) => {
      const size = measure(nodes);
      return size.count <= MAX_NODES && size.depth <= MAX_DEPTH;
    }, `Use at most ${MAX_NODES} components, nested ${MAX_DEPTH} deep.`),
});
export type InterfaceDocument = z.infer<typeof interfaceSchema>;

export const agentSchema = z.strictObject({
  title: line(80),
  description: z.string().trim().max(300),
  instructions: line(4000),
  /** Granted one by one by the owner; a new agent has none. */
  tools: z.array(z.enum(AGENT_TOOL_IDS)).max(AGENT_TOOL_IDS.length),
});
export type AgentDocument = z.infer<typeof agentSchema>;

export const ARTIFACT_FORMATS = ["markdown", "text", "json", "csv"] as const;
export const artifactSchema = z
  .strictObject({
    title: line(120),
    format: z.enum(ARTIFACT_FORMATS),
    body: z.string().min(1).max(40_000),
    /** The conversation it was saved from. */
    conversationId: z.uuid().optional(),
  })
  .refine(({ format, body }) => {
    if (format !== "json") return true;
    try {
      JSON.parse(body);
      return true;
    } catch {
      return false;
    }
  }, "The body is not valid JSON.");
export type ArtifactDocument = z.infer<typeof artifactSchema>;

export const projectSchema = z.strictObject({
  title: line(120),
  description: z.string().trim().max(2000),
});
export type ProjectDocument = z.infer<typeof projectSchema>;

const runBase = {
  agentId: z.uuid(),
  agentTitle: line(80),
  /** Wall-clock time of the whole request, audit included. */
  elapsedMs: z.number().int().nonnegative(),
};
export const experimentSchema = z
  .strictObject({
    title: line(80),
    prompt: line(8000),
    ranAt: z.iso.datetime(),
    runs: z
      .array(
        z.discriminatedUnion("ok", [
          z.strictObject({
            ...runBase,
            ok: z.literal(true),
            reply: z.string().min(1),
            model: z.string(),
            auditId: z.uuid(),
          }),
          z.strictObject({ ...runBase, ok: z.literal(false), message: z.string() }),
        ]),
      )
      .min(2)
      .max(3),
    /** The agent whose reply the owner preferred. */
    preferred: z.uuid().nullable(),
    notes: z.string().max(4000),
  })
  .refine(
    ({ preferred, runs }) =>
      preferred === null || runs.some((run) => run.ok && run.agentId === preferred),
    "Choose one of the replies in this experiment.",
  );
export type ExperimentDocument = z.infer<typeof experimentSchema>;

export interface DocumentContent {
  experiment: ExperimentDocument;
  agent: AgentDocument;
  interface: InterfaceDocument;
  artifact: ArtifactDocument;
  project: ProjectDocument;
}

const SCHEMAS = {
  agent: agentSchema,
  interface: interfaceSchema,
  artifact: artifactSchema,
  project: projectSchema,
  experiment: experimentSchema,
};

export function parseContent<K extends DocumentKind>(
  kind: K,
  value: unknown,
): { ok: true; content: DocumentContent[K] } | { ok: false; message: string } {
  const result = SCHEMAS[kind].safeParse(value);
  if (result.success) return { ok: true, content: result.data as DocumentContent[K] };
  const issue = result.error.issues[0];
  const where = issue?.path.join(".");
  return { ok: false, message: `${where ? `${where}: ` : ""}${issue?.message ?? "Invalid."}` };
}

/** Every data source a document reads, so the server serves those and no others. */
export function sourcesOf(document: InterfaceDocument) {
  const metrics = new Set<(typeof METRIC_IDS)[number]>();
  const feeds = new Map<(typeof FEED_IDS)[number], number>();
  const visit = (nodes: InterfaceNode[]) => {
    for (const node of nodes) {
      if (node.type === "metric") metrics.add(node.source);
      else if (node.type === "feed")
        feeds.set(node.source, Math.max(node.limit, feeds.get(node.source) ?? 0));
      else if ("children" in node) visit(node.children);
    }
  };
  visit(document.root);
  return { metrics: [...metrics], feeds: [...feeds].map(([source, limit]) => ({ source, limit })) };
}
