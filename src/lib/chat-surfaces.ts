/** Desk and persona ids. The system prompts are the Rust server's (`quesar-services/src/console/prompts.rs`). */
export type { ChatSurface, DeskId, PersonaId } from "@/lib/api/generated";
import type { PersonaId } from "@/lib/api/generated";

export const PERSONA_IDS: readonly PersonaId[] = ["abbey", "aviva", "abi"];

/** The model is sent at most this many of the latest messages (mlai's limit). */
export const CHAT_CONTEXT_MESSAGES = 12;
