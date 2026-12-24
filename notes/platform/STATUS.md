# QUESAR platform status

Working record of the platform directive (phases A to V). A row is "verified" only with
the evidence named. Last update: 2026-12-24.

| Phase | State | What exists, or what is missing |
| --- | --- | --- |
| H Conversations | verified, two gaps | Desk, console and agent history rebuilt from sealed audits: reopen, stop, retry, export, delete. Tests: `conversations.server.test.ts`, `chat.server.test.ts`. No history search yet; the `/abbey-bot` persona chat keeps no history. |
| J Agent studio | verified, first version | `/studio`: owner-written instructions, tools granted one by one (catalog search only), audited chat. |
| K Generated interfaces (GAMA) | verified, first version | Versioned schema, component, source and action registries, preview, save, undo and redo. Tests: `interface.server.test.ts`, `interface-view.test.tsx`. Named "Interfaces" in the product because `/gama` already describes the Swift framework. |
| Q Artifacts | verified, first version | Sealed, versioned, downloadable; chat replies can be saved as artifacts. |
| R Projects | verified, first version | Group agents, interfaces and artifacts. Conversations cannot join a project yet. |
| G AI SDK foundation | verified, partial | `/api/chat` holds replies until the audit is stored. Token-by-token display is given up on purpose. |
| P Laboratory | ready | Compare agents on one prompt. Not started. |
| S Developer platform | ready | Read-only API with revocable keys. Not started. |
| N Chat SDK | blocked | Needs a chosen platform and its bot credentials. |
| L WDBX, M ABI orchestration | blocked | Need the native binaries and a host that runs them. |
| V Release | blocked | The live site is a static export; server features need a host for `bun run build`. Migrations 0011 and 0012 must be applied there first (`bun run db:migrate`). |
| B, C, D, E, F, I, O, T, U | existing, not re-verified in full | Present before this work. The studio, desk and console chat pages had no axe WCAG 2.2 AA violations in light and dark. |

Model behaviour was exercised with a local stand-in for the xAI API, not a live provider.

Decision still open: the directive puts the server in Next.js, while `server/` is a Rust
replacement for it. The new features are in Next.js only; the Rust server covers just their
account deletion.
