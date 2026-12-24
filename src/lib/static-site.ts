/**
 * Static-site build (GitHub Pages, `bun run build:static`). There is no server:
 * no accounts, no database, no `/api/*`. Surfaces that need one render `ServerOnlyNotice` instead of calling it.
 */
export const staticSite = import.meta.env.VITE_STATIC_SITE === "true";
