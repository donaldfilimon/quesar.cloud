//! Server-side services for the quesar.cloud server.
//!
//! `crypto` seals data at rest exactly as `src/lib/server/crypto.server.ts`
//! does, so a value sealed by the Node server opens here and the other way
//! round.
//!
//! `rate_limit` is the database-backed fixed-window limiter of
//! `src/lib/server/rate-limit.server.ts`, over the same `rate_limits` table.
//!
//! `telemetry` holds the anonymous sink's event and path allowlists.
//! `text` holds the string helpers that measure and trim as ECMAScript does.
//! `inquiries` holds the contact form's rules and its insert.
//! `turnstile`, `quasar` and `commerce` are the configuration reads behind the
//! public functions: they take the environment as plain values and return their
//! own types, not wire types.
//! `llm` is the single model interface and `desk` the lexical catalog search.
//! `console` holds chat, consent, audits, history, usage and the admin reads;
//! it returns the `quesar-contract` types directly, as does `studio`, the sealed
//! document store, its generated interfaces and experiments, and API keys.
//! `workspace` holds the Google Drive and SharePoint connections.

pub mod billing;
pub mod catalog;
pub mod commerce;
pub mod console;
pub mod crypto;
pub mod desk;
pub mod inquiries;
pub mod llm;
pub mod notes;
pub mod quasar;
pub mod rate_limit;
pub mod studio;
pub mod telemetry;
pub mod text;
pub mod turnstile;
pub mod turnstile_verify;
pub mod workspace;
