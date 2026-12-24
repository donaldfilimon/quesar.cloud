# Running the live site from a Mac, behind DarkMind

DarkMind's gateway (`darkmind hosted`) starts `quesar-server`, shows it under its own
name, and answers its model calls. **Nothing here is switched on.** `https://quesar.cloud`
stays the static GitHub Pages site until you move its DNS.

    visitor → Cloudflare tunnel → darkmind (127.0.0.1:4242) → quesar-server (127.0.0.1:8787) → PostgreSQL
                                        ↑ model calls ↓
                                   model server (mlx_lm.server)

Tried on 2026-12-24 on one Mac with throwaway data and Qwen3 0.6B: sign-up, consent, chat in
the console, the desk and a studio agent, sealed audits, usage counts, and the error when the
model is stopped. **Not tried:** a tunnel, a public name, a restart at login, or many visitors.

> DarkMind is due to take over accounts and the database. When that lands, the database,
> encryption key and sign-in settings move there and this page changes.

## Know this first

- The site is down whenever this Mac is off, asleep, offline or updating.
- No persona model has been approved for DarkMind yet. Qwen3 0.6B proves the connection, but its
  answers are often wrong.
- Selling stays off. Leave `confirmed` as it is in `hosted.json` and `public.names` empty: the
  website is shown and the model API is not.

## 1. Prepare

You need PostgreSQL that starts by itself and keeps its data (not `scripts/dev-postgres.sh`,
which is thrown away), Bun, Rust and `darkmind` built with `hosted`.

Create an empty database, then copy `site.env.example` out of the repository and fill it in.
**Only you should enter the secrets.**

```bash
bun run build
```

```bash
cargo build --release --locked --manifest-path server/Cargo.toml -p quesar-server
```

Apply the migrations. This reads your settings in a subshell, so they don't stay in your terminal:

```bash
(set -a; . /ABSOLUTE/PATH/site.env; server/target/release/quesar-server migrate)
```

## 2. Connect the two

```bash
darkmind hosted init
```

```bash
darkmind hosted key website
```

Put the key in `site.env`. In `hosted.json`, list your model server under `nodes`, and add the
`site` part of `hosted.site.example.json`. Leave `public` out for now. Then:

```bash
darkmind hosted check
```

```bash
darkmind hosted serve
```

To try it on this Mac, set `PUBLIC_ORIGIN=http://site.localhost:4242` and leave out
`QUESAR_ENV`, then open that address. Create an account, accept the AI policy, send a
message, and check the Usage tab.

## 3. Staging name

Use `staging.quesar.cloud` before `quesar.cloud`. Passkeys made on one name don't work on the other.

1. Move the domain's nameservers to Cloudflare. **Copy every existing DNS record first**, including
   mail, so nothing else stops working.
2. Install `cloudflared`, create a tunnel, and send the staging name to `http://127.0.0.1:4242`.
3. Set `PUBLIC_ORIGIN` to the https address and `QUESAR_ENV=production`, and add the `public` part
   of `hosted.site.example.json`. `address_header` is safe only because the tunnel sets that header
   and the gateway listens on this Mac alone.
4. Register the sign-in redirect addresses you use (`notes/deploy/secrets-checklist.md`).
5. Restart, then check:

```bash
curl -i https://staging.quesar.cloud/api/readiness
```

Expect 200 and `"ready":true`. Repeat the test above from a phone that isn't on your network.

DarkMind can also take HTTPS itself, but its Let's Encrypt support has not been tried on a real name.

## 4. Keep it running

```bash
darkmind hosted at-login
```

This keeps the Mac awake and prints the command that starts it now. The model server, PostgreSQL
and `cloudflared` need to start at login too.

Back up every day, and keep the file away from this Mac and from `APP_ENCRYPTION_KEY`:

```bash
(set -a; . /ABSOLUTE/PATH/site.env; pg_dump -Fc "$DATABASE_URL" > quesar-$(date +%F).dump)
```

Restore into a new, empty database first and try the site with it:

```bash
pg_restore --no-owner --single-transaction -d NEW_DATABASE_URL quesar-YYYY-MM-DD.dump
```

`darkmind backup` covers its accounts and `hosted.json`, but not `site.env`.

## 5. Move quesar.cloud

Only after staging has worked for a while, and only you can decide this:

1. Write down the current GitHub Pages DNS records.
2. Change `names` and `PUBLIC_ORIGIN` to `quesar.cloud`, and register its redirect addresses.
3. Send `quesar.cloud` to the tunnel.

**To go back,** restore the GitHub Pages records. `docs/` still holds the static site.
Accounts and messages stay in the database.
