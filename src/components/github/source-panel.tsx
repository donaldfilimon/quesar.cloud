import { Link } from "@/framework/router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGithubData } from "@/lib/use-github-data";
import { README_NAMES } from "@/lib/github-readmes";
import { repos } from "@/lib/mlai/categories/repos";
import { GithubSectionStatus } from "./section-status";
import { pathForRepo } from "@/lib/catalog";

export function GithubStatusLine() {
  const { data, loading, retry } = useGithubData();
  return (
    <div className="mt-6">
      <GithubSectionStatus
        status={data?.sections.readmes}
        loading={loading}
        label="READMEs"
        retry={retry}
      />
    </div>
  );
}

/**
 * Until GitHub answers (and in the prerendered page, and if it never does),
 * the panel shows each repository's catalog summary: the same records the
 * repo list renders, so there is no second hand-kept copy to go stale.
 */
const catalogCards = README_NAMES.flatMap((name) => {
  const repo = repos.find((r) => r.name === name);
  return repo ? [{ name, excerpt: repo.summary }] : [];
});

export function SourcePanel() {
  const { data, loading, retry } = useGithubData();
  const live = data?.readmes ?? [];
  const cards: { name: string; excerpt: string; capturedAt?: string }[] = live.length
    ? live
    : catalogCards;
  const first = cards[0]?.name ?? "abi";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <GithubSectionStatus
        status={data?.sections.readmes}
        loading={loading}
        label="READMEs"
        retry={retry}
      />
      {!loading && !live.length ? (
        <p className="text-sm text-muted-foreground">
          README excerpts could not be loaded, so each tab shows the repository's catalog summary.
        </p>
      ) : null}
      {cards.length ? (
        <Tabs defaultValue={first} key={first} className="min-w-0 gap-4">
          <div className="-m-1 overflow-x-auto p-1">
            <TabsList aria-label="Repositories">
              {cards.map((item) => (
                <TabsTrigger key={item.name} value={item.name}>
                  {item.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {cards.map((card) => (
            <TabsContent key={card.name} value={card.name}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h3 className="text-xl">{card.name}</h3>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-base">
                  <p className="max-w-2xl">{card.excerpt}</p>
                  {card.capturedAt ? (
                    <p className="text-sm text-muted-foreground">
                      From the snapshot taken when this site was built,{" "}
                      <time dateTime={card.capturedAt}>
                        {new Date(card.capturedAt).toLocaleDateString()}
                      </time>
                      .
                    </p>
                  ) : null}
                </CardContent>
                <CardFooter>
                  <Button asChild variant="outline">
                    <Link to={pathForRepo(card.name) as never}>Open {card.name}</Link>
                  </Button>
                </CardFooter>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      ) : null}
    </div>
  );
}
