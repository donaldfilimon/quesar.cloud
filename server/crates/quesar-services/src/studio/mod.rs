//! The signed-in user's studio (`src/lib/server/{studio,interface,experiment,
//! api-keys}.server.ts`).
//!
//! Agents, interfaces, artifacts, projects and experiments are documents in
//! one sealed, versioned store: content is AES-256-GCM sealed under the
//! document, its kind and its owner, and `head` names the version in use.
//! Every query is scoped by the owner's user id.

mod content;
mod documents;
mod experiment;
mod interface;
pub mod keys;

pub use content::{parse, sources_of};
pub use documents::{MAX_DOCUMENTS, MAX_VERSIONS, Save};
