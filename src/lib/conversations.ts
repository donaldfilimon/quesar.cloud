/** Server functions for the signed-in user's own conversation history. */
import { createServerFn } from "@/framework/server-fn";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { CHAT_SURFACES } from "@/lib/chat-surfaces";

export type {
  ConversationMessage,
  ConversationRecord,
  ConversationSummary,
} from "./server/conversations.server";

const byId = z.object({ id: z.string().max(64) });

export const listMyConversations = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({ surface: z.enum(CHAT_SURFACES).optional(), projectId: z.uuid().optional() })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/conversations.server")).listConversations(
      context.userId,
      data.surface,
      {
        projectId: data.projectId,
      },
    ),
  );

export const readMyConversation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => byId.parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/conversations.server")).readConversation(context.userId, data.id),
  );

export const fileMyConversation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z.object({ id: z.uuid(), projectId: z.uuid().nullable() }).parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/conversations.server")).fileConversation(
      context.userId,
      data.id,
      data.projectId,
    ),
  );

export const deleteMyConversation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => byId.parse(input))
  .handler(async ({ context, data }) =>
    (await import("./server/conversations.server")).deleteConversation(context.userId, data.id),
  );

export const searchMyConversations = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) =>
    z
      .object({ surface: z.enum(CHAT_SURFACES), query: z.string().trim().min(2).max(200) })
      .parse(input),
  )
  .handler(async ({ context, data }) =>
    (await import("./server/conversations.server")).searchConversations(
      context.userId,
      data.surface,
      data.query,
    ),
  );
