# Deploying the live site

These files run the whole live site (sign-in, console, chat, studio) on one Linux
machine with Docker: Caddy for HTTPS, `quesar-server`, and PostgreSQL. **Nothing is
deployed yet**, and `https://quesar.cloud` stays the static GitHub Pages build until
its DNS is moved (see [Cutover](#cutover)).

| File                             | What it is                                                          |
| -------------------------------- | ------------------------------------------------------------------- |
| [`../Dockerfile`](../Dockerfile) | One image: the live export and the server. Holds no secrets.        |
| [`compose.yaml`](compose.yaml)   | The proxy, the server, the database and the one-off `migrate` step. |
| [`Caddyfile`](Caddyfile)         | HTTPS, compression, HSTS and the trusted client-address header.     |
| [`env.example`](env.example)     | Every setting. Copy it to `deploy/.env`, which git ignores.         |

To run it from a Mac behind DarkMind instead, without Docker, see [`mac/README.md`](mac/README.md).

## You need

- A Linux machine with Docker Engine and the Compose plugin, and ports 80 and 443 open.
  Building the image needs several GB of memory and disk; a small machine can run an
  image built elsewhere.
- A host name whose DNS points at the machine. Start with a separate one, such as
  `staging.example.com`, not `quesar.cloud`.

## First deploy

Run everything from `deploy/`, on a clean checkout of the commit you are releasing.

```bash
cd deploy
```

```bash
cp env.example .env && chmod 600 .env
```

Fill in the four values under "Required": `QUESAR_HOST`, `POSTGRES_PASSWORD`,
`APP_ENCRYPTION_KEY` and `QUESAR_RELEASE` (`git rev-parse --short HEAD`). Store a copy
of `APP_ENCRYPTION_KEY` somewhere other than this machine.

```bash
docker compose build server
```

```bash
docker compose run --rm migrate
```

```bash
docker compose up -d --wait
```

The server refuses to start on a database that was never migrated, and answers 503 to
everything but `/api/readiness` until its configuration is sound.

If you started it before migrating, run `migrate`, then:

```bash
docker compose up -d --wait --force-recreate server proxy
```

## Check it

```bash
curl -i https://YOUR_HOST/api/readiness
```

Expect 200 and `"ready":true`. That covers configuration only, so also create an
account, sign out and in, save a field note, and try each provider you configured.
`server/README.md` lists what must be settled first under "Before go-live", and
`notes/deploy/secrets-checklist.md` has the redirect URIs to register for the host.

Logs are JSON:

```bash
docker compose logs -f server
```

## Release a new version

Check out the new commit, back up the database, set `QUESAR_RELEASE` to the commit, then
repeat the `build`, `migrate` and `up` commands. Migrations run in one transaction per
file; when none is pending, `migrate` does nothing. Replacing the server interrupts the
site for a few seconds.

**Roll back** by setting `QUESAR_RELEASE` to the earlier commit, whose image is still on
the machine, and running `docker compose up -d --wait`. This does not undo migrations: if
the newer release changed the schema, check first that the older server works with it.

## Back up and restore

```bash
docker compose exec -T db pg_dump -U quesar -Fc quesar > quesar-$(date +%F).dump
```

Copy the file off the machine, and keep it apart from `APP_ENCRYPTION_KEY`: the dump holds
sealed text that only the key opens, along with emails and other unsealed records.
Nothing schedules backups for you.

To restore, **replacing everything in the current database**:

```bash
docker compose stop server
```

```bash
docker compose exec -T db pg_restore -U quesar -d quesar --clean --if-exists --single-transaction < quesar-YYYY-MM-DD.dump
```

```bash
docker compose up -d --wait
```

`docker compose down` keeps the data. `docker compose down -v` deletes the database.

## Our own models

`DARKMIND_URL` accepts plain `http` only on the same machine. In a container `127.0.0.1` is the
container itself, so with Docker, DarkMind needs an `https` address. Run it as in
[`mac/README.md`](mac/README.md) if both are on one Mac.

## Another host

The image also runs on any container platform that terminates HTTPS and has PostgreSQL.
Compose sets these for you; elsewhere set them yourself, beside the values in `env.example`:

- `DATABASE_URL`, with `?sslmode=require` or stricter when it crosses a network.
- `PUBLIC_ORIGIN`, for example `https://staging.example.com`.
- `TRUSTED_PROXY`, naming a header the platform's proxy overwrites or appends to
  (`server/README.md`, "Client addresses behind a proxy"). Never name one that a client can set.
- `QUESAR_LISTEN`, if the platform expects a port other than 8787 (`0.0.0.0:<port>`).

The health check path is `/api/readiness`, and the release command is the image with the
argument `migrate`.

## Cutover

Moving `quesar.cloud` itself is a separate decision, after staging has passed:

1. Lower the DNS record's TTL and register the OAuth redirect URIs for `quesar.cloud`.
2. Set `QUESAR_HOST=quesar.cloud`. Passkeys made on the staging host will not work there.
3. Point the DNS records at the machine. Caddy gets the certificate once they resolve to it.
   The Caddyfile serves only `QUESAR_HOST`; add a redirect if `www` should work too.

To go back, restore the GitHub Pages DNS records. `docs/` still holds the static site.

## Not included

- Pilot invoices: the image has no `wdbx` binary, so invoices report "not configured".
- Scheduled backups, monitoring, alerts, and more than one server.
