import { createFileRoute } from "@/framework/router";
import { LinkItem, PageClose, PageHero, RouteFrame, Section } from "@/components/site";
import { researchContext } from "@/lib/mlai/categories/research-context";
import { pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const title = "Research implementations — Quesar";
const description =
  "Nested MLAI implementation cases: platform layers, document pipeline, mobile vault, Quasar generation, Abbey claims, WDBX specimen, and research export.";

export const Route = createFileRoute("/research/implementations")({
  head: () => ({
    ...pageHead(title, description),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/research/implementations",
          title,
          description,
          researchContext.map((item) => ({
            url: `/research/implementations/${item.slug}`,
            name: item.title,
          })),
        ),
      ),
    ],
  }),
  component: ImplementationsPage,
});

function ImplementationsPage() {
  return (
    <RouteFrame>
      <PageHero
        title="What the repositories actually contain."
        lede="Seven nested readings. Each one stays inside a source revision and says what that source does not prove."
      />
      <Section>
        <ul className="flex flex-col gap-3">
          {researchContext.map((item) => (
            <li key={item.slug}>
              <LinkItem
                to={`/research/implementations/${item.slug}`}
                title={item.title}
                body={item.summary}
                heading="h2"
              >
                {item.relatedTopics.map((name) => name.toUpperCase()).join(" · ")} ·{" "}
                {item.sources.length} sources
              </LinkItem>
            </li>
          ))}
        </ul>
      </Section>
      <PageClose primary={{ to: "/research", label: "Research index" }} />
    </RouteFrame>
  );
}
