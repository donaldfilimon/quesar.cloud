import type { DeskId } from "@/lib/chat-surfaces";

export const desks = [
  { id: "abbey", name: "Abbey", line: "Care first. Scaffold the next step." },
  { id: "aviva", name: "Aviva", line: "Clarity always. No borrowed certainty." },
  { id: "abi", name: "Abi", line: "Competence. Route to what the ledger can prove." },
  { id: "quesar", name: "Quesar", line: "Inspect the stack. Name what is current." },
  { id: "wdbx", name: "WDBX", line: "Retrieve from the on-site catalog, then cite." },
] as const;

export type { DeskId };
