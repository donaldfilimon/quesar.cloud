import { useMemo, useState } from "react";
import { AppLink } from "@/components/site/app-link";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { repos, type RepoKind } from "@/lib/mlai/categories/repos";
import { useGithubData } from "@/lib/use-github-data";
import { GithubSectionStatus } from "./section-status";
import { pathForRepo } from "@/lib/catalog";
import { isAbsoluteUrl } from "@/lib/internal";
import { cn } from "@/lib/utils";

const FEATURED = new Set<string>(repos.map((r) => r.name));

function relTime(iso: string) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const days = Math.max(0, Math.round((Date.now() - then) / 86_400_000));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.round(days / 30)}mo ago`;
  return `${Math.round(days / 365)}y ago`;
}

function eventLabel(type: string) {
  if (type === "PushEvent") return "pushed";
  if (type === "CreateEvent") return "created";
  if (type === "IssuesEvent") return "issue";
  if (type === "PullRequestEvent") return "pull request";
  if (type === "ReleaseEvent") return "release";
  if (type === "WatchEvent") return "starred";
  if (type === "ForkEvent") return "forked";
  return type.replace(/Event$/, "").toLowerCase();
}

export function RepoList({ compact = false }: { compact?: boolean }) {
  const { data, loading, retry } = useGithubData();
  const live = useMemo(() => data?.repos ?? [], [data]);
  const events = data?.events ?? [];
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | RepoKind>("all");

  const catalog = useMemo(() => {
    const byName = new Map(live.map((r) => [r.name, r]));
    return repos
      .filter((repo) => kind === "all" || repo.kind === kind)
      .filter((repo) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        const hay = `${repo.name} ${repo.summary} ${repo.language}`.toLowerCase();
        return hay.includes(q);
      })
      .map((repo) => ({ repo, live: byName.get(repo.name) }));
  }, [live, query, kind]);

  const extras = useMemo(() => {
    if (compact || query.trim()) return [];
    return live.filter((r) => !FEATURED.has(r.name) && !r.archived).slice(0, 12);
  }, [live, compact, query]);

  return (
    <div className="flex flex-col gap-6">
      <GithubSectionStatus
        status={data?.sections.repos}
        loading={loading}
        label="repository metadata"
        retry={retry}
      />

      {!compact ? (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, language, or summary"
            aria-label="Filter repositories"
            className="md:max-w-sm"
          />
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={1.5}
            value={kind}
            onValueChange={(value) => {
              if (value) setKind(value as "all" | RepoKind);
            }}
            aria-label="Repository kind"
            className="flex-wrap"
          >
            {(["all", "core", "surface", "skill", "related"] as const).map((k) => (
              <ToggleGroupItem key={k} value={k} className="capitalize">
                {k}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}

      <ul className={cn("grid gap-3", compact ? "sm:grid-cols-2" : "lg:grid-cols-2")}>
        {catalog.map(({ repo, live: row }) => {
          const badge = repo.badge ?? (row?.archived ? "archived" : null);
          const summary = repo.pinnedSummary ? repo.summary : row?.description || repo.summary;
          return (
            <li key={repo.name} className="flex">
              <Item asChild variant="outline" className="p-4">
                <AppLink to={repo.href} external={isAbsoluteUrl(repo.href)}>
                  <ItemContent className="gap-1.5 self-start">
                    <ItemTitle className="line-clamp-none flex-wrap font-mono break-all">
                      {repo.owner}/{repo.name}
                      {badge ? (
                        <Badge variant="secondary" className="font-sans">
                          {badge}
                        </Badge>
                      ) : null}
                    </ItemTitle>
                    <p>{summary}</p>
                    {row?.topics?.length ? (
                      <ItemDescription>{row.topics.slice(0, 6).join(" · ")}</ItemDescription>
                    ) : null}
                    <p className="text-muted-foreground">
                      {row?.language ?? repo.language}
                      {row ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          {row.stars} {row.stars === 1 ? "star" : "stars"}
                          {row.updated ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              {relTime(row.updated)}
                            </>
                          ) : null}
                        </>
                      ) : null}
                    </p>
                  </ItemContent>
                </AppLink>
              </Item>
            </li>
          );
        })}
      </ul>

      {catalog.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No repositories match that filter.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : null}

      {!compact && extras.length ? (
        <div className="mt-8 flex flex-col gap-4">
          <h2 className="text-xl">Also public</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {extras.map((row) => (
              <li key={row.name} className="flex">
                <Item asChild variant="outline">
                  <AppLink to={pathForRepo(row.name)}>
                    <ItemContent className="self-start">
                      <ItemTitle className="font-mono">{row.name}</ItemTitle>
                      <ItemDescription>{row.description || "No description."}</ItemDescription>
                      <p className="text-muted-foreground">
                        {row.language ? `${row.language} · ` : ""}
                        {row.stars} {row.stars === 1 ? "star" : "stars"} · {relTime(row.updated)}
                      </p>
                    </ItemContent>
                  </AppLink>
                </Item>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!compact ? (
        <div className="mt-8 flex flex-col gap-4">
          <h2 className="text-xl">Recent public activity</h2>
          <GithubSectionStatus
            status={data?.sections.events}
            loading={loading}
            label="public activity"
            retry={retry}
          />
          {events.length ? (
            <ul className="divide-y border-y">
              {events.map((event) => (
                <li
                  key={event.id}
                  className="flex items-baseline justify-between gap-4 py-3 text-sm"
                >
                  <p className="text-muted-foreground">
                    <AppLink
                      to={pathForRepo(event.repo.split("/").pop() ?? event.repo)}
                      className="font-mono text-foreground underline-offset-4 hover:underline"
                    >
                      {event.repo}
                    </AppLink>{" "}
                    {eventLabel(event.type)}
                  </p>
                  <p className="shrink-0 text-muted-foreground">{relTime(event.created)}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
