/** The signed-in user's own conversation history, rebuilt by the server from their audits. */
import { serverFn } from "@/lib/api/client";

export type {
  ConversationMessage,
  ConversationRecord,
  ConversationSummary,
} from "@/lib/api/generated";

export const listMyConversations = serverFn("conversations.listMyConversations");
export const readMyConversation = serverFn("conversations.readMyConversation");
export const fileMyConversation = serverFn("conversations.fileMyConversation");
export const deleteMyConversation = serverFn("conversations.deleteMyConversation");
export const searchMyConversations = serverFn("conversations.searchMyConversations");
