/**
 * Studio document types. The Rust server parses every write and every read
 * (`server/crates/quesar-services/src/studio/content.rs`), so there is no second
 * validator here.
 */
import type {
  AgentDocument,
  ArtifactDocument,
  DocumentKind,
  ExperimentDocument,
  InterfaceDocument,
  ProjectDocument,
  StudioDocument as AnyStudioDocument,
} from "@/lib/api/generated";

export type {
  AgentDocument,
  ArtifactDocument,
  DocumentKind,
  ExperimentDocument,
  InterfaceDocument,
  InterfaceNode,
  ProjectDocument,
} from "@/lib/api/generated";

export interface DocumentContent {
  experiment: ExperimentDocument;
  agent: AgentDocument;
  interface: InterfaceDocument;
  artifact: ArtifactDocument;
  project: ProjectDocument;
}

/** One saved document of a known kind. */
export type StudioDocument<K extends DocumentKind> = Omit<AnyStudioDocument, "kind" | "content"> & {
  kind: K;
  content: DocumentContent[K];
};
