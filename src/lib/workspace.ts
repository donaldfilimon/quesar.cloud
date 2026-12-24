/** The signed-in user's field notes on architecture nodes. */
import { serverFn } from "@/lib/api/client";

export const listNotes = serverFn("workspace.listNotes");
export const addNote = serverFn("workspace.addNote");
export const deleteNote = serverFn("workspace.deleteNote");
