# QUESAR platform status

Working record of the platform directive (phases A to V). A row is "verified" only with
the evidence named. Last update: 2026-12-24.

| Phase | State | What exists, or what is missing |
| --- | --- | --- |
| H Conversations | verified | Desk, console, persona and agent history rebuilt from sealed audits: reopen, search (newest 1,000 audits), stop, retry, export, delete. Tests: `conversations.server.test.ts`, `chat.server.test.ts`. |
| J Agent studio | verified, first version | `/studio`: owner-written instructions, tools granted one by one (catalog search only), audited chat. |
| K Generated interfaces (GAMA) | verified, first version | Versioned schema, component, source and action registries, preview, save, undo and redo. Tests: `interface.server.test.ts`, `interface-view.test.tsx`. Named "Interfaces" in the product because `/gama` already describes the Swift framework. |
| Q Artifacts | verified, first version | Sealed, versioned, downloadable; chat replies can be saved as artifacts. |
| R Projects | verified, first version | Group agents, interfaces, artifacts, experiments and conversations. A conversation is filed or removed from the project; later turns follow it. Tests: `conversations.server.test.ts`. |
| G AI SDK foundation | verified, partial | `/api/chat` holds replies until the audit is stored. Token-by-token display is given up on purpose. |
| P Laboratory | verified, first version | One prompt sent to two or three agents, replies and timings recorded by the server, preference and notes. Agents use no tools there. No scoring or repeated runs. Tests: `experiment.server.test.ts`. |
| S Developer platform | verified, first version | Hashed, expiring, revocable keys and `GET /api/v1/artifacts`. No write access, SDK or webhooks. Tests: `api-keys.server.test.ts`. |
| Observability (own usage) | verified, first version | Console Usage tab: 30 days of the owner's audited replies by model, place and day, with the provider's token counts and measured time. Unreported counts show as unknown. Failed requests are not recorded, and there is no price or operator-wide view. Tests: `usage.server.test.ts`. |
| N Chat SDK | blocked | Needs a chosen platform and its bot credentials. |
| L WDBX, M ABI orchestration | blocked | Need the native binaries and a host that runs them. |
| V Release | blocked | The live site is a static export; server features need a host for `bun run build`. Migrations 0011 to 0014 must be applied there first (`bun run db:migrate`). |
| B, C, D, E, F, I, O, T, U | existing, not re-verified in full | Present before this work. The studio, desk and console chat pages had no axe WCAG 2.2 AA violations in light and dark. |

The production build was run against local PostgreSQL with all 14 migrations applied, and the
studio, lab, API key, persona, usage and project flows were driven in a browser there.

Model behaviour was exercised with a local stand-in for the xAI API, not a live provider.

Decision still open: the directive puts the server in Next.js, while `server/` is a Rust
replacement for it. The new features are in Next.js only; the Rust server covers just their
account deletion.
