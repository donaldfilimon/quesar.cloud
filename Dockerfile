# The live site in one image: the Next.js export and the Rust server that serves it.
# deploy/README.md says how to run it. No secret belongs in this file or the image.

FROM oven/bun:1.4.5 AS bun

FROM node:24-bookworm-slim AS site
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

FROM rust:1.97-slim-bookworm AS server
# The passkey library links OpenSSL.
RUN apt-get update \
    && apt-get install -y --no-install-recommends pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/ ./
RUN cargo build --release --locked -p quesar-server --bin quesar-server

# Same Debian release as the build stage, so the glibc matches.
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends libssl3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server /app/server/target/release/quesar-server /usr/local/bin/quesar-server
COPY --from=site /app/server/site ./site
COPY migrations ./migrations
# The port is reachable only through the container's network; put an HTTPS proxy in front.
ENV QUESAR_LISTEN=0.0.0.0:8787 \
    QUESAR_SITE_DIR=/app/site \
    QUESAR_MIGRATIONS_DIR=/app/migrations \
    QUESAR_ENV=production
USER 65532:65532
EXPOSE 8787
# `migrate` as the argument applies the migrations instead of serving.
ENTRYPOINT ["quesar-server"]
