# Server deployment: secrets and settings checklist

This checklist is for Donald. Claude sets no secret values.

The static site on GitHub Pages needs **none** of these. They are for `quesar-server` (`server/README.md`), the Rust process that serves the live site. It has no host yet; put the values in that host's private environment, never in the repository. `deploy/README.md` has the deployment files and steps; with them, the values go in `deploy/.env`, and `DATABASE_URL`, `PUBLIC_ORIGIN`, `QUESAR_ENV` and `TRUSTED_PROXY` are set for you.

| Variable | Needed for | How to get it |
|---|---|---|
| `DATABASE_URL` | all accounts and stored data (required) | An empty PostgreSQL database. Run `quesar-server migrate` before the first start and before each release that adds a migration. |
| `QUESAR_ENV` | production rules (required) | `production` |
| `PUBLIC_ORIGIN` | cookies, request checks, OAuth callbacks, passkeys (required) | `https://quesar.cloud`, the production origin. Passkeys bind to this host name, so passkeys registered under one host do not work under another. |
| `APP_ENCRYPTION_KEY` | sealed audits, studio, invoices and workspace tokens (required) | `openssl rand -base64 32`. **Back it up.** Losing it strands every sealed value. |
| `APP_ENCRYPTION_KEY_PREVIOUS` | key rotation only | the old key while you rotate |
| `TRUSTED_PROXY` | rate limits per client | `x-real-ip`, `x-forwarded-for` or `cloudflare`, whichever header your proxy overwrites. Unset, every visitor shares one limit. |
| `ADMIN_EMAILS` | `/admin` | comma-separated. The account must also have a linked Google or Apple sign-in; X and passkeys do not count. |
| `XAI_API_KEY` *or* `CLOUDFLARE_AI_GATEWAY_URL` + `_TOKEN` + `_ID` *or* `DARKMIND_URL` + `_KEY` | model calls | xAI console; a Cloudflare AI Gateway with a Google AI Studio key; or our own models: the gateway's address, and the key `darkmind hosted key website` shows once (making a new one ends the old one). `DARKMIND_URL` is https, or plain http on this same machine only. Optional `LLM_PROVIDER=xai\|gemini\|darkmind`; set it when the site should use only our own models. |
| `GOOGLE_SIGNIN_CLIENT_ID` / `_SECRET` | "Continue with Google" | Optional: without it, sign-in reuses the Drive client below. Either way, add the redirect URI `https://quesar.cloud/api/auth/callback/google` to the OAuth client (scopes `openid email profile`). |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | "Continue with Apple" | Apple Developer → Identifiers → a **Services ID** (this is `APPLE_CLIENT_ID`) with Sign in with Apple enabled, domain `quesar.cloud`, return URL `https://quesar.cloud/api/auth/callback/apple`. Keys → a key with Sign in with Apple → download the `.p8` (its contents are `APPLE_PRIVATE_KEY`; `\n`-escaped is fine) and note its Key ID and your Team ID. The app mints Apple's client-secret JWT from these itself. Apple posts back from `https://appleid.apple.com`, which the server accepts for that callback only. |
| `TWITTER_CLIENT_ID` / `_SECRET` | "Continue with X" | developer.x.com → a project app → User authentication settings → OAuth 2.0, type Web App, callback `https://quesar.cloud/api/auth/callback/twitter`, then copy the OAuth 2.0 client id and secret. |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` | Google Drive source | Google Cloud Console → Credentials → OAuth client (Web). Redirect URI `https://quesar.cloud/api/workspace/callback/google`. On the consent screen, add the scope `https://www.googleapis.com/auth/drive.metadata.readonly` and enable the Drive API. |
| `MICROSOFT_OAUTH_CLIENT_ID` / `_SECRET` / `_TENANT` | SharePoint/OneDrive source | Entra ID → App registrations → Web redirect `https://quesar.cloud/api/workspace/callback/microsoft`. Delegated permissions `Files.Read.All`, `User.Read`, `offline_access`. **The client secret expires**: diarise the renewal. Tenant defaults to `common`. |
| `STRIPE_PAYMENT_LINK`, `BILLING_PROVIDER` | profile billing | a Stripe Payment Link (https) |
| `TURNSTILE_SITE_KEY` / `_SECRET` / `_HOSTNAMES` | contact form bot check | Cloudflare Turnstile widget for `quesar.cloud`. All three are needed, otherwise the form refuses inquiries as "misconfigured". |
| `QUASAR_SERVICE_ORIGIN` | default origin for the Quasar screens | optional |

Sign-in methods appear only when their credentials exist: email/password and passkeys are always on (with a server); each of Google, Apple and X shows up once its variables are set, so a partly configured deployment never shows a button that fails.

**Release order:** choose the host and an isolated database, configure the variables, run `quesar-server migrate`, start the server behind an HTTPS proxy, then check `/api/readiness`, `/login`, `/console` and `/admin`, and each provider with a real account, before asking for production cutover. `server/README.md` lists what must be true first ("Before go-live"). Production answers 503 until it has a Postgres URL, an HTTPS origin and an encryption key. The server deletes expired audits itself, so no scheduled job is needed.

`/api/readiness` reports configuration only; it does not prove the database answers or is migrated.

**Rollback:** retain the previous deploy artifact and a tested backup/restore receipt. Rolling back code does not undo migrations. Irreversible schema/data changes require a separately reviewed forward repair or restore, with downtime/data-loss consequences assessed before release.
