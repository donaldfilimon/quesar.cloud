import { createFileRoute } from "@/framework/router";

/** The key owner's artifacts, without bodies. See `src/lib/server/api-keys.server.ts`. */
export const Route = createFileRoute("/api/v1/artifacts")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        (await import("@/lib/server/api-keys.server")).handleArtifactList(request),
    },
  },
});
