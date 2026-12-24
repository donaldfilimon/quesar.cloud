# Running the live site from a Mac, behind DarkMind

DarkMind's gateway (`darkmind hosted`) shows the site under its own name and runs everything
behind it: accounts, their data and the models. `quesar-server` only hosts the pages. **Nothing here is switched on.** `https://quesar.cloud`
stays the static GitHub Pages site until you move its DNS.

    visitor → Cloudflare tunnel → darkmind (127.0.0.1:4242) → quesar-server (127.0.0.1:8787): pages
                                        ↑ /api/* ───────────────────┘
                                        ├→ people service → PostgreSQL
                                        └→ model server (mlx_lm.server)

Tried on 2026-12-24 on one Mac with throwaway data and a stand-in model: the browser suite in
`e2e/server/` passed through both servers (sign-up, passkeys, consent, chat, studio, deletion), a
request without the key was refused, and a stopped people service came back by itself. **Not
tried:** a tunnel, a public name, a restart at login, or many visitors.

## Know this first

- The site is down whenever this Mac is off, asleep, offline or updating.
- No persona model has been approved for DarkMind yet. Qwen3 0.6B proves the connection, but its
  answers are often wrong.
- Selling stays off. Leave `confirmed` as it is in `hosted.json` and `public.names` empty: the
  website is shown and the model API is not.

## 1. Prepare

You need PostgreSQL's programs (`brew install postgresql@16`), Bun, Rust and `darkmind` built with
`hosted`. DarkMind creates and starts the database itself.

Copy `site.env.example` out of the repository. **Only you should enter the secrets.**

```bash
bun run build
```

```bash
cargo build --release --locked --manifest-path server/Cargo.toml -p quesar-server
```

## 2. Connect the two

```bash
darkmind hosted init
```

In DarkMind's source folder, build the people service and set it up:

```bash
cargo build --release --locked --manifest-path services/quesar/server/Cargo.toml
```

```bash
darkmind hosted people
```

This writes `people.env`, which holds the key for what is encrypted. DarkMind's backups leave it
out, so **keep a copy somewhere other than this Mac**. Keys for Google, Apple or X sign-in go in it.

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

To try it on this Mac, open `http://site.localhost:4242`. Create an account, accept the AI policy, send a
message, and check the Usage tab.

## 3. Staging name

Use `staging.quesar.cloud` before `quesar.cloud`. Passkeys made on one name don't work on the other.

1. Move the domain's nameservers to Cloudflare. **Copy every existing DNS record first**, including
   mail, so nothing else stops working.
2. Install `cloudflared`, create a tunnel, and send the staging name to `http://127.0.0.1:4242`.
3. Add the `public` part of `hosted.site.example.json`. `address_header` is safe only because the tunnel sets that header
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

This keeps the Mac awake and prints the command that starts it now. The model server and
`cloudflared` need to start at login too.

DarkMind saves the database every six hours and puts the last copy back if the database is lost;
anything newer is gone. Back up as well, and keep the file away from this Mac:

```bash
darkmind backup
```

It covers the accounts, the people's data and `hosted.json`, but not `people.env` or `site.env`.

## 5. Move quesar.cloud

Only after staging has worked for a while, and only you can decide this:

1. Write down the current GitHub Pages DNS records.
2. Change `names` to `quesar.cloud`, and register its redirect addresses.
3. Send `quesar.cloud` to the tunnel.

**To go back,** restore the GitHub Pages records. `docs/` still holds the static site.
Accounts and messages stay in the database.
