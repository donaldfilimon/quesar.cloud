import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

/**
 * quesar.cloud on the Next.js App Router
 * (notes/superpowers/specs/2026-10-26-nextjs-app-router-port.md). Every build is a
 * static export; there are two:
 *
 * - live (the default: `bun run dev`, `bun run build`): the full site. Its pages call
 *   `/api/*` on the origin that serves them, which is the Rust server (`server/`).
 *   `bun run dev` proxies `/api/*` to it (`QUESAR_API_ORIGIN`).
 * - static (`QUESAR_NEXT_MODE=static`, `bun run build:static`): GitHub Pages, with no
 *   server; pages that need one show `ServerOnlyNotice` (src/lib/static-site.ts).
 *
 * Route modules live in `src/routes` and `scripts/next-routes.ts` generates `app/`
 * from them.
 */
const staticSite = process.env.QUESAR_NEXT_MODE === "static";
const dev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // A dev server with `output: "export"` refuses rewrites, which live mode needs.
  ...(dev && !staticSite
    ? {
        rewrites: async () => [
          {
            source: "/api/:path*",
            destination: `${process.env.QUESAR_API_ORIGIN ?? "http://127.0.0.1:8787"}/api/:path*`,
          },
        ],
      }
    : { output: "export" as const }),
  // URLs stay `/docs`, as on the live site; `scripts/next-export.ts` then moves each
  // `docs.html` to `docs/index.html`, which Pages and the Rust server both serve.
  trailingSlash: false,
  // The narrated-film capture (e2e/film) runs its own dev server beside any other build.
  distDir: process.env.QUESAR_NEXT_DIST ?? ".next",
  images: { unoptimized: true },
  reactStrictMode: true,
  // The source commit, not a random id: rebuilding unchanged source reproduces
  // docs/ byte for byte, so a republish diff shows only real changes.
  generateBuildId: () => {
    try {
      return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim();
    } catch {
      return null;
    }
  },
  // AGENTS.md is the owner's standing rules; `next dev` must not inject its own block.
  agentRules: false,
  // `bun run typecheck` covers src/ and app/ with tsconfig.next.json; the build doesn't repeat it.
  typescript: { tsconfigPath: "tsconfig.next.json", ignoreBuildErrors: true },
  webpack(config, { webpack, dev }) {
    // Records written while the dev server runs (film receipts, notes, the published
    // site) are not inputs and must not trigger rebuilds.
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/notes/**",
          "**/.superpowers/**",
          "**/docs/**",
          "**/server/**",
        ],
      };
    }
    config.plugins.push(
      new webpack.DefinePlugin({
        "import.meta.env.VITE_STATIC_SITE": JSON.stringify(String(staticSite)),
        "import.meta.env.VITE_FILM_CAPTURE": JSON.stringify(process.env.VITE_FILM_CAPTURE ?? ""),
        "import.meta.env.MODE": JSON.stringify(
          staticSite ? "static" : dev ? "development" : "production",
        ),
        "import.meta.env.DEV": JSON.stringify(dev),
      }),
    );
    return config;
  },
};

export default nextConfig;
