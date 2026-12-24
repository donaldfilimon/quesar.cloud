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
| V Release | blocked | The public site is a static export; server features need a host and PostgreSQL for the Rust server (`server/README.md`), migrated with `quesar-server migrate`. |
| B, C, D, E, F, I, O, T, U | existing, not re-verified in full | Present before this work. The studio, desk and console chat pages had no axe WCAG 2.2 AA violations in light and dark. |

The live features moved to the Rust server in `server/` on 2026-12-24, and the Next.js server
was removed. The `*.server.test.ts` files named above went with it; the same rules are tested
in `server/crates/` now:

| Part | State | Evidence or what is missing |
| --- | --- | --- |
| Chat, consent, audits, history, usage, admin, audit expiry | tested | `quesar-server/tests/api_console.rs`. |
| Studio, interfaces, experiments, agents, API keys, `/api/v1` | tested | `quesar-server/tests/api_studio.rs`. |
| Workspace connections | tested | `quesar-server/tests/api_workspace.rs`, against an in-process provider. Never run against Google or Microsoft. |
| Commerce | tested | Against a stand-in only; never run with the native `wdbx` binary. |
| The pages on the Rust server | tested in Chromium | `bun run test:e2e:server`: sign-up, sign-in, passkey, sessions, deletion, notes, chat, history, usage, studio (agents, an experiment, an artifact, a project), API key, contact. Workspace connections and invoices are not driven there. |
| Our own models (`LLM_PROVIDER=darkmind`) | tested | `quesar-services/tests/llm.rs`, and `api_console.rs` over HTTP against a stand-in gateway. |

Model behaviour was exercised with scripted replies, not a live provider.
