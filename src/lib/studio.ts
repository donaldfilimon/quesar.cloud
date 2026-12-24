/**
 * The signed-in user's studio: agents, interfaces, artifacts, projects, experiments
 * and API keys. Experiment results are written only by the server that ran them.
 */
import { serverFn } from "@/lib/api/client";

export type { ApiKeySummary, DocumentSummary, InterfaceData } from "@/lib/api/generated";
export type { StudioDocument } from "@/lib/studio/documents";

export const listStudio = serverFn("studio.listStudio");
export const readStudio = serverFn("studio.readStudio");
export const saveStudio = serverFn("studio.saveStudio");
export const stepStudio = serverFn("studio.stepStudio");
export const deleteStudio = serverFn("studio.deleteStudio");
export const draftInterface = serverFn("studio.draftInterface");
export const readInterfaceData = serverFn("studio.readInterfaceData");
export const runLab = serverFn("studio.runLab");
export const rateLab = serverFn("studio.rateLab");
export const listApiKeys = serverFn("studio.listApiKeys");
export const createApiKey = serverFn("studio.createApiKey");
export const revokeApiKey = serverFn("studio.revokeApiKey");
