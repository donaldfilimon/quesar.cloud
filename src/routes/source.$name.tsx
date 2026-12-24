import { createFileRoute, Link } from "@/framework/router";
import { CellMachine } from "@/components/apps/cell-machine";
import { PageClose, PageHero, Section, TruthList } from "@/components/site";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/site/status-badge";
import { pathForRepo, repoDocs, repoPaths } from "@/lib/catalog";
import { useGithubData } from "@/lib/use-github-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/source/$name")({
  // `repoDocs` is only referenced from `loader` and `component`, which share one
  // lazy chunk; `head` reads loaderData so the catalog stays out of the main bundle.
  // Unknown names are not a 404 (the page falls back to live GitHub data).
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const name = params.name;
    const doc = repoDocs[name] ?? repoDocs[name.toLowerCase()];
    return {
      title: doc?.title ?? name,
      description: doc?.lede ?? `Public repository ${name}, described on this site.`,
    };
  },
  head: ({ loaderData, params }) =>
    pageHead(
      `${loaderData?.title ?? params.name} — Source`,
      loaderData?.description ?? `Public repository ${params.name}, described on this site.`,
    ),
  component: SourceRepoPage,
});

function SourceRepoPage() {
  const { name } = Route.useParams();
  const decoded = decodeURIComponent(name);
  const canonical = pathForRepo(decoded);
  const doc = repoDocs[decoded] ?? repoDocs[decoded.toLowerCase()];
  // The shared store: one GitHub load per page, snapshot fallback on the
  // static site, and failures that leave the page on its curated copy.
  const { data } = useGithubData();
  const live = data?.repos.find((row) => row.name === decoded) ?? null;

  if (canonical !== `/source/${encodeURIComponent(decoded)}` && repoPaths[decoded]) {
    return (
      <Section>
        <div className="flex flex-col items-start gap-4">
          <h1 className="text-3xl">{decoded}</h1>
          <p className="text-muted-foreground">This repository has a product page.</p>
          <Button asChild>
            <Link to={canonical as never}>Open {decoded}</Link>
          </Button>
        </div>
      </Section>
    );
  }

  return (
    <>
      <PageHero
        title={doc?.title ?? decoded}
        lede={
          live?.description ||
          doc?.lede ||
          "Public repository. Described here so the catalog is complete without sending you away."
        }
      >
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {doc ? <StatusBadge status={doc.status} /> : <StatusBadge status="research" />}
          <span className="text-muted-foreground">
            {live?.language ?? doc?.language ?? "public"}
          </span>
        </div>
      </PageHero>
      <Section>
        {doc ? <TruthList heading="h2" items={doc.sections} /> : null}
        {decoded === "cell-machine" ? (
          <div className="mt-8">
            <CellMachine />
          </div>
        ) : null}
        {live ? (
          <p className="mt-6 text-muted-foreground">
            {live.stars} stars · updated {live.updated.slice(0, 10)}
          </p>
        ) : null}
      </Section>
      <PageClose
        primary={{ to: "/source", label: "Source catalog" }}
        next={[
          { to: "/developers", label: "Developers", body: "Live READMEs when GitHub answers." },
        ]}
      />
    </>
  );
}
