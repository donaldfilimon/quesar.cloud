import { serverFn } from "@/lib/api/client";
import { staticSite } from "@/lib/static-site";

/**
 * The deployment's default Quasar service origin (`QUASAR_SERVICE_ORIGIN`), or null
 * when unset or malformed. Not user data and not a secret: it is the value the
 * browser is told to call, and it falls back to `http://localhost:4700` on null.
 */
const getQuasarDefaultOrigin = serverFn("quasar.getQuasarDefaultOrigin");

/** What components call: the static preview has no server, so it has no configured default. */
export function quasarDefaultOrigin(): Promise<string | null> {
  return staticSite ? Promise.resolve(null) : getQuasarDefaultOrigin();
}
