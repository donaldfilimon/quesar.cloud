import { createFileRoute } from "@/framework/router";

/** One of the key owner's artifacts. See `src/lib/server/api-keys.server.ts`. */
export const Route = createFileRoute("/api/v1/artifacts/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        (await import("@/lib/server/api-keys.server")).handleArtifactRead(request, params.id),
    },
  },
});
