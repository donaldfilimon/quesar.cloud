import { createFileRoute, notFound } from "@/framework/router";
import { ArticleBody, SourceChips } from "@/components/site/article";
import { Crumbs } from "@/components/site/crumbs";
import { ResearchSidebar } from "@/components/site/research-nav";
import { BulletList, ChipRow, PageClose, PageHero, Pager, Section } from "@/components/site";
import { researchContext } from "@/lib/mlai/categories/research-context";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/research/implementations/$slug")({
  // `researchContext` is only referenced from `loader` and `component`, which share
  // one lazy chunk; `head` reads loaderData so the dataset stays out of the main bundle.
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const item = researchContext.find((entry) => entry.slug === params.slug);
    if (!item) throw notFound();
    return { title: item.title, summary: item.summary };
  },
  head: ({ loaderData }) =>
    pageHead(
      `${loaderData?.title ?? "Implementation"} — MLAI research`,
      loaderData?.summary ?? "MLAI implementation case.",
    ),
  component: ImplementationPage,
});

function ImplementationPage() {
  const { slug } = Route.useParams();
  const index = researchContext.findIndex((item) => item.slug === slug);
  const item = researchContext[index];
  if (!item) throw notFound();
  const prev = index > 0 ? researchContext[index - 1] : undefined;
  const next = index < researchContext.length - 1 ? researchContext[index + 1] : undefined;

  return (
    <>
      <Crumbs
        items={[
          { to: "/research", label: "Research" },
          { to: "/research/implementations", label: "Implementations" },
          { label: item.title },
        ]}
      />
      <PageHero title={item.title} lede={item.summary} compact />
      <Section className="!pt-10">
        <div className="grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <ResearchSidebar current={item.slug} />
          <div className="flex min-w-0 flex-col gap-10">
            <ChipRow items={item.relatedTopics.map((topic) => topic.toUpperCase())} />
            <ArticleBody sections={item.sections} />
            <div className="flex max-w-3xl flex-col gap-4">
              <h2 className="text-2xl">Limitations</h2>
              <BulletList items={item.limitations} columns="" />
            </div>
            <div className="flex max-w-3xl flex-col gap-4">
              <h2 className="text-2xl">Supporting sources</h2>
              <SourceChips
                sources={item.sources.map((source) => ({
                  title: source.title,
                  url: source.url,
                  scope: `Revision ${source.revision}`,
                }))}
              />
            </div>
            <Pager
              index={{ to: "/research/implementations", label: "All implementations" }}
              prev={
                prev
                  ? { to: `/research/implementations/${prev.slug}`, label: prev.title }
                  : undefined
              }
              next={
                next
                  ? { to: `/research/implementations/${next.slug}`, label: next.title }
                  : undefined
              }
            />
          </div>
        </div>
      </Section>
      <PageClose
        primary={{ to: "/research", label: "Research index" }}
        next={item.relatedTopics.slice(0, 1).map((topic) => {
          const overview = {
            ai: "ai-overview",
            wdbx: "wdbx-overview",
            sea: "sea-overview",
            gpu: "gpu-overview",
            mcp: "mcp-overview",
            tui: "tui-overview",
          }[topic];
          return {
            to: `/research/${overview}`,
            label: `${topic.toUpperCase()} overview`,
            body: "The track note this case sits under.",
          };
        })}
      />
    </>
  );
}
