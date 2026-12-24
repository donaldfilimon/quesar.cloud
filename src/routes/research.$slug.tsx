import { Badge } from "@/components/ui/badge";
import { createFileRoute, Link, notFound } from "@/framework/router";
import { MathArticleBody } from "@/components/site/math-article";
import { Crumbs } from "@/components/site/crumbs";
import { ResearchSidebar } from "@/components/site/research-nav";
import { BulletList, LinkItem, PageClose, PageHero, Section } from "@/components/site";
import { productJourneys } from "@/lib/mlai/categories/product-journeys";
import { research } from "@/lib/mlai/categories/research";
import { researchContext } from "@/lib/mlai/categories/research-context";
import { jsonLdScript, researchArticleLd } from "@/lib/mlai/structured-data";
import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
import { sentenceCase } from "@/lib/utils";
import { extendDescription, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/research/$slug")({
  // The datasets are only referenced from `loader` and `component`, which share one
  // lazy chunk; `head` reads loaderData so they stay out of the main bundle.
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const paper = research.publications.find((item) => item.slug === params.slug);
    if (!paper) throw notFound();
    return {
      title: paper.title,
      abstract: extendDescription(paper.abstract, paper.practicalSummary),
      ld: researchArticleLd(paper),
    };
  },
  head: ({ loaderData }) => ({
    ...pageHead(
      `${loaderData?.title ?? "Research"} — MLAI`,
      loaderData?.abstract ?? "MLAI research note.",
    ),
    scripts: loaderData ? [jsonLdScript(loaderData.ld)] : [],
  }),
  component: ResearchPaper,
});

function ResearchPaper() {
  const { slug } = Route.useParams();
  const index = research.publications.findIndex((item) => item.slug === slug);
  const paper = research.publications[index];
  if (!paper) throw notFound();
  const next = research.publications[(index + 1) % research.publications.length];
  const relatedProducts = productJourneys.filter((product) =>
    (product.researchSlugs as readonly string[]).includes(paper.slug),
  );
  return (
    <>
      <Crumbs
        items={
          paper.slug.endsWith("-overview")
            ? [{ to: "/research", label: "Research" }, { label: paper.title }]
            : [
                { to: "/research", label: "Research" },
                {
                  to: `/research/${research.tracks.find((track) => track.id === paper.topic)?.overviewSlug ?? "ai-overview"}`,
                  label: paper.topic.toUpperCase(),
                },
                { label: paper.title },
              ]
        }
      />
      <PageHero title={paper.title} lede={paper.abstract} compact>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{sentenceCase(paper.tag)}</Badge>
          <Badge variant="outline">{paper.status}</Badge>
          <span>{paper.authors}</span>
          <span>{sentenceCase(paper.date)}</span>
          <span>{paper.readTime}</span>
          {sentenceCase(paper.documentType.replaceAll("-", " ")) ===
          sentenceCase(paper.tag) ? null : (
            <span>{sentenceCase(paper.documentType.replaceAll("-", " "))}</span>
          )}
        </div>
      </PageHero>
      <Section className="!pt-10">
        <div className="grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <ResearchSidebar current={paper.slug} />
          <div className="flex min-w-0 max-w-3xl flex-col gap-12">
            <dl className="grid gap-x-10 gap-y-6 border-y py-6 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <dt className="font-medium">Practical summary</dt>
                <dd className="text-muted-foreground">{paper.practicalSummary}</dd>
              </div>
              <div className="flex flex-col gap-1.5">
                <dt className="font-medium">Status</dt>
                <dd className="text-muted-foreground">
                  {paper.statusNote} Reviewed {paper.reviewedAt}.
                </dd>
              </div>
            </dl>
            <MathArticleBody sections={paper.body} />
            <section className="flex flex-col gap-4">
              <h2 className="text-2xl">Limitations</h2>
              <BulletList items={paper.limitations} columns="" />
            </section>
            <Evidence paper={paper} />
            <Related paper={paper} />
            <nav aria-label="Related products" className="flex flex-wrap gap-2">
              {relatedProducts.map((product) => (
                <Button key={product.slug} asChild variant="outline">
                  <Link to="/products/$slug" params={{ slug: product.slug }}>
                    Explore {product.name}
                  </Link>
                </Button>
              ))}
              <Button asChild variant="outline">
                <Link to="/products">All products</Link>
              </Button>
            </nav>
            <div className="flex flex-col items-start gap-6 border-t pt-8">
              {next && next.slug !== paper.slug ? (
                <LinkItem
                  to={`/research/${next.slug}`}
                  title={next.title}
                  body={next.practicalSummary}
                  heading="h2"
                >
                  Next article
                </LinkItem>
              ) : null}
              <Button asChild>
                <Link to="/contact">Work with our research team</Link>
              </Button>
            </div>
          </div>
        </div>
      </Section>
      <PageClose
        primary={{ to: "/research", label: "Research index" }}
        next={[{ to: "/docs", label: "Docs", body: "Implementation notes for the same stack." }]}
      />
    </>
  );
}

function Related({ paper }: { paper: (typeof research.publications)[number] }) {
  const siblings = research.publications
    .filter((item) => item.topic === paper.topic && item.slug !== paper.slug)
    .slice(0, 3);
  const cases = researchContext
    .filter((item) => item.relatedTopics.includes(paper.topic))
    .slice(0, 3);
  if (!siblings.length && !cases.length) return null;
  return (
    <>
      {siblings.length ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">More on this track</h2>
          <ul className="flex flex-col gap-3">
            {siblings.map((item) => (
              <li key={item.slug}>
                <LinkItem to={`/research/${item.slug}`} title={item.title} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {cases.length ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Nested implementations</h2>
          <ul className="flex flex-col gap-3">
            {cases.map((item) => (
              <li key={item.slug}>
                <LinkItem to={`/research/implementations/${item.slug}`} title={item.title} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** Sources with their revisions, and downloads with page counts and hashes (mlai ResearchArticleEvidence). */
function Evidence({ paper }: { paper: (typeof research.publications)[number] }) {
  return (
    <>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl">Supporting sources</h2>
        <ul className="flex flex-col gap-3">
          {paper.sources.map((source) => (
            <li key={`${source.url}-${source.title}`}>
              <LinkItem to={source.url} title={source.title}>
                {source.kind} · revision{" "}
                <code className="font-mono break-all">{source.revision}</code>
              </LinkItem>
            </li>
          ))}
        </ul>
      </section>
      {paper.attachments.length ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Downloads</h2>
          <ul className="flex flex-col gap-3">
            {paper.attachments.map((attachment) => (
              <li key={attachment.url}>
                <Item asChild variant="outline" className="flex-nowrap p-4">
                  <a href={attachment.url} download>
                    <ItemContent className="gap-1.5">
                      <ItemTitle className="line-clamp-none text-base">
                        {attachment.title} (PDF)
                      </ItemTitle>
                      <span className="text-sm text-muted-foreground">
                        {attachment.edition === "historical"
                          ? "Historical edition"
                          : "Current edition"}{" "}
                        · {attachment.date} · {attachment.pages} pages
                      </span>
                      <span className="text-sm break-all text-muted-foreground">
                        SHA-256: <code className="font-mono">{attachment.sha256}</code>
                      </span>
                    </ItemContent>
                    <ItemActions className="self-start pt-1">
                      <DownloadIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                    </ItemActions>
                  </a>
                </Item>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
