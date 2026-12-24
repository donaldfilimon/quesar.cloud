import type { InterfaceDocument } from "@/lib/studio/documents";

/** A new interface: useful as it is, with no model needed. */
export const STARTER: InterfaceDocument = {
  schemaVersion: 1,
  title: "My overview",
  root: [
    {
      type: "grid",
      columns: 3,
      children: [
        { type: "metric", source: "conversations.count" },
        { type: "metric", source: "artifacts.count" },
        { type: "metric", source: "notes.count" },
      ],
    },
    { type: "feed", source: "conversations.recent", limit: 5 },
    { type: "action", action: "open.desk" },
  ],
};
