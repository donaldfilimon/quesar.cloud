import { serverFn } from "@/lib/api/client";
import type { AskPersonaInput } from "@/lib/api/generated";
import type { ChatResult } from "@/lib/console";
import { staticSite } from "@/lib/static-site";

const askPersona = serverFn("ai.askPersona");

/**
 * What components call. The static GitHub Pages build has no server, so it
 * answers honestly instead of calling one that does not exist.
 */
export function askPersonaFromClient(input: { data: AskPersonaInput }): Promise<ChatResult> {
  if (staticSite) {
    return Promise.resolve({
      ok: false,
      reason: "llm_not_configured",
      message:
        "The live model runs on the server deployment; this is the static preview, so no model call was made.",
    });
  }
  return askPersona(input);
}
