# Project instructions (quesar.cloud)

Donald's standing rules for this repository, plus what an agent gets wrong
without help. OpenCode does not load `CLAUDE.md` beside this file, so **read
`CLAUDE.md` before a non-trivial change**: it has the full command set and the
architecture map. Server variables, routes and tests are in `server/README.md`.

## Commands

A fresh clone has no `node_modules`: run `bun install --frozen-lockfile` first
(Bun >= 1.4.2, Node >= 24).

- `bun run check` is the gate: format:check, typecheck, lint, test,
  check:server, build, stopping at the first failure. There is no CI. It needs
  Cargo and local PostgreSQL binaries (`initdb`, `pg_ctl`).
- Tests are Vitest: `bun run test`, never bare `bun test`, and never
  `bun --bun`. One file: `bunx vitest run <file> -t "<name>"`.
- One Rust test (the database tests fail without this wrapper):
  `scripts/dev-postgres.sh exec cargo test --manifest-path server/Cargo.toml --locked -p <crate> <name>`
- If the static site can change, also run, in this order: `bun run build:static`,
  `bun run check:static`, `bun run check:seo`, `bun run test:e2e`. They test the
  built `docs/`, not `src/`. `test:e2e:server` needs `bun run build` first.
- Root lint, typecheck, Prettier and Vitest skip `server/`, `sidecars/` and
  `native/`, so a green root run says nothing about them.

## Generated files: change the source, never the output

| Output                                                           | Source and command                                                                                                                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `app/` pages, `src/framework/route-registry.gen.ts`              | `src/routes/`, then `bun run routes`; commit the result, the build fails on drift                                                                                                                                  |
| `src/lib/api/generated/`                                         | `server/crates/quesar-contract`, then `GEN_CONTRACT_TYPES=1 cargo test --manifest-path server/Cargo.toml -p quesar-contract --test drift`                                                                          |
| four `server/contract/*.json` files listed in `server/README.md` | after changing routes, inquiry rules or the architecture list: `GEN_CONTRACT_VECTORS=1 bunx vitest run src/lib/contract/public-contract.test.ts`. The other vectors are frozen formats: fix the code, not the file |
| `docs/` (the public site)                                        | the `quesar-static-publish` skill. Rebuild only to publish, in its own `build(docs): ...` commit after the source commit                                                                                           |

`app/layout.tsx`, `app/not-found.tsx` and the `app/*/route.ts` handlers are
hand-written.

## Easy to miss

- New UI that calls the server must check `staticSite` (`src/lib/static-site.ts`)
  and render `ServerOnlyNotice`, or the public site ships a dead control.
- New server calls go through `serverFn` or `apiRequest` in
  `src/lib/api/client.ts`, not a bare `fetch`. Chat, telemetry, auth and the
  workspace connectors have their own existing clients.
- Schema changes are a new numbered `migrations/*.sql`; never edit an applied
  one. Add any new per-user table to
  `server/crates/quesar-auth/src/deletion.rs`.
- `scripts/*.ts` run on Node's type stripping: erasable TypeScript only, and
  `.ts` extensions on imports.
- Public copy is typed data in `src/lib/mlai/` and `src/lib/site-identity.ts`,
  and each capability carries a status. Never describe unfinished work as
  shipping.
- Work lands through a pull request to `main`, with conventional commit messages.

## Standing decisions

- **This is the main MLAI/Quesar site as of 2026-09-22.** It supersedes
  `donaldfilimon/MLAI-CORPORATION-WWW` (archived on GitHub, merged here at
  `8077dd1`). Port any remaining feature from that history; never revive it for
  new site work.
- **Next.js App Router (2026-10-26, Donald's decision).** Asked whether the
  rule above ruled out Next.js, Donald chose to port this repository from
  TanStack Start + Vite to Next.js 16 anyway. That is a port of this source, not
  a revival of `MLAI-CORPORATION-WWW`, which stays retired. Route modules keep
  their `createFileRoute` shape on `@/framework/router`; `app/` is generated
  from them.
  Spec and verification record:
  `notes/superpowers/specs/2026-10-26-nextjs-app-router-port.md`.
- **The server is Rust (2026-12-24, Donald's decision).** `server/` replaced the
  Next.js server, Better Auth and PGLite. Next.js only builds the static export
  that `quesar-server` serves beside `/api/*`. Do not add server code to `src/`
  or `app/`. Its database starts empty; Better Auth rows are never imported.
- **No longer a Grok App Builder project (2026-09-23).** The repo began as a
  Grok export; its sandbox contract, platform chrome (PWA middleware, preview
  bridge, "Created with Grok" pill) and sandbox tooling were removed. Do not
  export from Grok into this repo again: an export would push the removed files
  back to `main`. Grok-generated media and attachments are kept under
  `notes/grok-export/`.
- **The cinematic showcase lives in `src/cinematic/`.** It was ported from
  `mlai/apps/mlai/src/{film,trailer,abbey-trailer,explainer,mega,design}` plus
  `components/CinematicShell.tsx`. The playback core is
  `src/lib/trailer-engine/`, vendored from `mlai/packages/trailer-engine`. The
  six `/showcase/*` rooms are `ssr: false` routes that lazy-load
  `src/cinematic/rooms/<room>.tsx`. `src/components/site/trailer.tsx` (the MP4
  player) remains the `/showcase` and home teaser.
- `CinematicShell` portals to `<body>`, because the route wrapper
  `.page-enter` keeps a transform that would trap `position: fixed`. Keep the
  portal.
- Narration is Kokoro TTS, loaded from jsdelivr only when the viewer presses
  Play (or turns the voice on); there is no Web Speech fallback, and captions
  and a transcript carry the words when it cannot run. The films are
  orientation, not benchmarks, so keep their VISION/ROADMAP labels.
- Always `git fetch` before pushing, and never force-push.

## Merged from mlai (2026-09-22): deliberate deviations and runtime config

Spec: `notes/superpowers/specs/2026-09-22-mlai-merge-design.md`. Checklist: `notes/merge/gap-matrix.md`.

- **Google Drive and Microsoft SharePoint/OneDrive use our own OAuth connectors**
  (`/api/workspace/*`). These are _data connectors_, not sign-in methods.
- **Sign-in is first-party** (`server/crates/quesar-auth`): email/password,
  passkeys, and Google, Apple and X, each offered only once its credentials are
  set. No broker.
- **Admin** = `ADMIN_EMAILS` allowlist **plus** a linked Google or Apple
  account. An allowlisted email/password account is refused, because sign-up is
  open and unverified; X and passkeys never grant admin
  (`server/crates/quesar-auth/src/admin.rs`, with tests proving each refusal).
- **Every app table is user-scoped by the session's `user.id`.** WorkOS,
  organisations and MFA are retired.
- **Data at rest**: audits and workspace refresh tokens are sealed with
  AES-256-GCM under `APP_ENCRYPTION_KEY` (`server/crates/quesar-services/src/crypto.rs`).
  Without the key those features refuse; they never store plaintext.
- **One LLM interface**: `server/crates/quesar-services/src/llm.rs` (xAI, the Cloudflare AI
  Gateway → Gemini, or our own models on darkmind). No provider means an honest "not configured" state.
- **Account deletion** (Donald authorized it on 2026-09-22):
  `server/crates/quesar-auth/src/deletion.rs` revokes workspace grants and
  deletes per-user rows. Inquiries are unlinked, not deleted.
- **Static preview build** (`bun run build:static`, the Next static export,
  published from `docs/` by GitHub Pages): `VITE_STATIC_SITE=true` (defined by
  `next.config.ts` for that build) makes every server feature render
  `ServerOnlyNotice` instead of calling the server. The GitHub panels fetch
  GitHub's public API from the browser, and contact opens an email. `docs/`
  contains only the built site; internal records are in `notes/`.
- **Rate limits are database-backed** (`rate_limits` table), so they hold across
  restarts and instances.

| Env var                                                                                             | Feature                                                                                                                                             | Missing means                                                                                |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `XAI_API_KEY` / `CLOUDFLARE_AI_GATEWAY_URL`+`_TOKEN`+`_ID` / `DARKMIND_URL`+`_KEY` / `LLM_PROVIDER` | model calls                                                                                                                                         | "model not configured"; desk answers from the catalog                                        |
| `APP_ENCRYPTION_KEY` (32 bytes, `openssl rand -base64 32`)                                          | audits, studio, workspace tokens, invoices; keys rate-limit subjects                                                                                | those features refuse; production answers 503                                                |
| `APP_ENCRYPTION_KEY_PREVIOUS`                                                                       | key rotation                                                                                                                                        | values sealed under the old key stop opening; connectors show "reconnect"                    |
| `ADMIN_EMAILS`                                                                                      | `/admin`                                                                                                                                            | nobody is admin                                                                              |
| `PUBLIC_ORIGIN`                                                                                     | the public HTTPS origin: same-origin rule, cookies, OAuth callbacks, passkey relying party                                                          | only the local `:8080` origins are trusted, passkeys use `localhost`; production answers 503 |
| `GOOGLE_SIGNIN_CLIENT_ID`/`_SECRET` (falls back to `GOOGLE_OAUTH_*`)                                | Google sign-in                                                                                                                                      | no Google button                                                                             |
| `APPLE_CLIENT_ID`/`_TEAM_ID`/`_KEY_ID`/`_PRIVATE_KEY`                                               | Apple sign-in (client secret minted from the key)                                                                                                   | no Apple button                                                                              |
| `TWITTER_CLIENT_ID`/`_SECRET`                                                                       | X sign-in                                                                                                                                           | no X button                                                                                  |
| `GOOGLE_OAUTH_CLIENT_ID`/`_SECRET`, `MICROSOFT_OAUTH_CLIENT_ID`/`_SECRET`/`_TENANT`                 | workspace sources                                                                                                                                   | connect buttons disabled                                                                     |
| `STRIPE_PAYMENT_LINK`, `BILLING_PROVIDER`                                                           | profile billing                                                                                                                                     | "billing not configured"                                                                     |
| `TURNSTILE_SITE_KEY`/`_SECRET`/`_HOSTNAMES`                                                         | contact form bot check                                                                                                                              | form works without the challenge, rate-limited                                               |
| `TRUSTED_PROXY` (`x-real-ip`, `x-forwarded-for` or `cloudflare`)                                    | the client address behind a proxy, for rate limits and Turnstile. Name only a header the proxy overwrites, or callers can forge it                  | no header is trusted: every client behind a proxy shares its address                         |
| `QUASAR_SERVICE_ORIGIN`                                                                             | Quasar screens default origin                                                                                                                       | user sets the origin in `/quasar/settings`                                                   |
| `DATABASE_URL`                                                                                      | persistence (PostgreSQL)                                                                                                                            | account features answer 503; there is no in-memory fallback                                  |
| `QUESAR_API=darkmind` with `DARKMIND_URL`+`_KEY`                                                    | darkmind answers `/api/*` (accounts, data, models) and this server only hosts the pages; the variables above then belong in darkmind's `people.env` | this server answers `/api/*` itself                                                          |

`server/README.md` lists the server's remaining variables.

## Local development

- Run `bun run server` (127.0.0.1:8787) beside `bun run dev` (port 8080, which
  proxies `/api/*`). `server/` is not hot-reloaded: restart it after a change.
- **The Rust server does not read `.env` files**, and `bun run` does not pass
  `.env.local` on to it. Export the values first:
  `set -a; . ./.env.local; set +a; bun run server`. `.env.local` is git-ignored.
- For account features, start a throwaway database, export its URL as
  `DATABASE_URL`, and run `bun run db:migrate` before the server, which refuses
  to start on an unmigrated database. `scripts/dev-postgres.sh start` prints the
  URL; `stop` deletes the data.
- The server trusts only the `:8080` origins unless `PUBLIC_ORIGIN` is set; on
  another port, start it with `PUBLIC_ORIGIN=http://localhost:<port>`, or
  sign-up is refused.
- The native shell's dependencies live in `native/package.json`, outside the
  root build.
