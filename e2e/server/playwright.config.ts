import { defineConfig } from "@playwright/test";

/**
 * The live site in a browser: the export in `server/site` (`bun run build` first)
 * served by the Rust server over a throwaway database, with a scripted model
 * (`server/crates/quesar-server/examples/e2e_server.rs`).
 */
const port = process.env.E2E_SERVER_PORT ?? "8799";
// `localhost`, not 127.0.0.1: browsers keep Secure cookies and passkeys over http only there.
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: ".",
  workers: 1,
  outputDir: "../../test-results/server",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    cwd: "../..",
    command:
      "scripts/dev-postgres.sh exec cargo run --manifest-path server/Cargo.toml --locked -p quesar-server --example e2e_server",
    env: {
      QUESAR_LISTEN: `127.0.0.1:${port}`,
      QUESAR_SITE_DIR: "server/site",
      PUBLIC_ORIGIN: baseURL,
      // Lets each test come from its own address: sign-ups are rate limited per client.
      TRUSTED_PROXY: "x-real-ip",
      // A public test value, not a secret.
      APP_ENCRYPTION_KEY: Buffer.alloc(32, 4).toString("base64"),
    },
    url: `http://127.0.0.1:${port}/api/readiness`,
    // SIGTERM lets the server drop its database.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    reuseExistingServer: false,
    timeout: 600_000,
  },
});
