import type { GithubPayload } from "./github-data";
export type { GithubPayload, LiveRepo, ReadmeCard, EventItem, Freshness } from "./github-data";

/**
 * GitHub data, read by the browser from GitHub's public API. Anything it cannot load
 * is filled from the snapshot captured when the site was built. The parser stays out
 * of the initial route payload.
 */
export async function loadGithubData(force = false): Promise<GithubPayload> {
  const data = await import("./github-data");
  const live = await data.fetchGithubPayload(force);
  // The snapshot is fetched only when it can fill something.
  if (!data.needsSnapshot(live)) return live;
  const { loadGithubSnapshot } = await import("./github-snapshot");
  return data.withSnapshot(live, await loadGithubSnapshot());
}
