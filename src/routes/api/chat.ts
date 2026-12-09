import { createFileRoute } from "@/framework/router";

/** Authenticated AI SDK chat stream (desk / console / persona). Server build only. */
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleChatRequest } = await import("@/lib/server/chat.server");
        return handleChatRequest(request);
      },
    },
  },
});
