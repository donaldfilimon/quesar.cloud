/** Server functions for the signed-in user's studio: agents, interfaces, artifacts, projects. */
import { createServerFn } from "@/framework/server-fn";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { DOCUMENT_KINDS } from "@/lib/studio/schemas";

export type { ApiKeySummary } from "./server/api-keys.server";
export type { InterfaceData } from "./server/interface.server";
export type { DocumentSummary, StudioDocument } from "./server/studio.server";

const kind = z.enum(DOCUMENT_KINDS);
/** Experiment results are written only by the server that ran them. */
const editableKind = kind.exclude(["experiment"]);
const id = z.uuid();
const head = z.number().int().positive();

export const listStudio = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) =>
    (await import("./server/studio.server")).listDocuments(context.userId),
  );

export const readStudio = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ kind, id }).parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/studio.server")).readDocument(context.userId, data.kind, data.id),
  );

export const saveStudio = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({
        kind: editableKind,
        id: id.optional(),
        head: head.optional(),
        projectId: id.nullish(),
        content: z.unknown(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/studio.server")).saveDocument(context.userId, data),
  );

export const stepStudio = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z.object({ kind, id, head, direction: z.enum(["undo", "redo"]) }).parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/studio.server")).stepDocument(
      context.userId,
      data.kind,
      data.id,
      data.head,
      data.direction,
    ),
  );

export const deleteStudio = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ id }).parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/studio.server")).deleteDocument(context.userId, data.id),
  );

export const draftInterface = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({ request: z.string().trim().min(1).max(2000), current: z.unknown().optional() })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/interface.server")).generateInterface(
      context.userId,
      data.request,
      data.current,
    ),
  );

export const readInterfaceData = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ id }).parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/interface.server")).interfaceData(context.userId, data.id),
  );

export const runLab = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({
        prompt: z.string().trim().min(1).max(8000),
        agentIds: z.array(id).min(2).max(3),
        projectId: id.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/experiment.server")).runExperiment(context.userId, data),
  );

export const rateLab = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({
        id,
        head,
        preferred: id.nullable(),
        notes: z.string().max(4000),
        projectId: id.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/experiment.server")).rateExperiment(context.userId, data),
  );

export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) =>
    (await import("./server/api-keys.server")).listKeys(context.userId),
  );

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(60),
        days: z.union([z.literal(30), z.literal(90), z.literal(365)]),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/api-keys.server")).createKey(context.userId, data.name, data.days),
  );

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ id }).parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/api-keys.server")).revokeKey(context.userId, data.id),
  );
