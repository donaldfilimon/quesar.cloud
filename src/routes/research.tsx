import { createFileRoute, Link } from "@/framework/router";
import { useMemo, useState } from "react";
import {
  CopyGrid,
  FilterChips,
  LinkItem,
  PageClose,
  PageHero,
  RouteFrame,
  Section,
} from "@/components/site";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { research } from "@/lib/mlai/categories/research";
import { researchContext } from "@/lib/mlai/categories/research-context";
import { researchSources, researchTopics } from "@/lib/mlai/categories/research-topics";
import { ogImage } from "@/lib/og-image";
import { sentenceCase } from "@/lib/utils";
import { pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const topicOptions = [
  { value: "all", label: "All tracks" },
  ...research.tracks.map((track) => ({ value: track.id, label: track.name })),
] as const;

const kindOptions = [
  { value: "all", label: "All documents" },
  { value: "overview", label: "Overviews" },
  { value: "research-note", label: "Notes" },
  { value: "implementation-guide", label: "Guides" },
] as const;

const title = "Research — MLAI memory, retrieval, and orchestration";
const description =
  "Research notes for MLAI and Quesar: memory architecture, retrieval, provenance, local inference, and implementation case studies with sources attached.";

export const Route = createFileRoute("/research")({
  head: () => ({
    ...pageHead(title, description, ogImage("research")),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/research",
          title,
          description,
          research.publications.map((paper) => ({
            url: `/research/${paper.slug}`,
            name: paper.title,
          })),
        ),
      ),
    ],
    links: [
      {
        rel: "alternate",
        type: "application/rss+xml",
        title: "MLAI lab notes, research and releases",
        href: "/feed.xml",
      },
    ],
  }),
  component: ResearchPage,
});

function ResearchPage() {
  const [topic, setTopic] = useState<(typeof topicOptions)[number]["value"]>("all");
  const [kind, setKind] = useState<(typeof kindOptions)[number]["value"]>("all");
  const papers = useMemo(
    () =>
      research.publications.filter((paper) => {
        if (topic !== "all" && paper.topic !== topic) return false;
        if (kind !== "all" && paper.documentType !== kind) return false;
        return true;
      }),
    [topic, kind],
  );
  const cases = useMemo(
    () =>
      topic === "all"
        ? researchContext
        : researchContext.filter((item) => item.relatedTopics.includes(topic)),
    [topic],
  );

  return (
    <RouteFrame>
      <PageHero
        title="Ideas with their evidence attached."
        lede="Six tracks, the public notes on each, and the nested implementation cases that pin those claims to source. Citations stay on the page. Borrowed benchmarks do not."
      />

      <Section
        title="Start from the subject, not a paper pile."
        lede="Six research areas, from AI assistance and durable memory to evidence selection and integration. Start with practical applications, then inspect the sources, implementation status, and limitations."
      >
        <p className="mb-8 text-muted-foreground">
          Put these ideas in context:{" "}
          <Link to="/products" className="text-link underline underline-offset-4">
            explore ABI, Abbey, WDBX and Quasar
          </Link>
          , or{" "}
          <Link to="/get-started" className="text-link underline underline-offset-4">
            choose a starting point
          </Link>
          .
        </p>
        <CopyGrid
          columns="md:grid-cols-2"
          items={research.tracks.map((track) => ({
            title: track.name,
            body: track.description,
            note: track.availability,
            href: `/research/${track.overviewSlug}`,
          }))}
        />
      </Section>

      <Section
        title="Precise language. No borrowed benchmarks."
        lede="If a number is not produced by a repository test or a documented artifact, it does not appear here."
      >
        <CopyGrid
          items={researchTopics.map((item) => ({
            title: item.title,
            body: `${item.body} Applies to ${item.applies}.`,
            status: item.status,
          }))}
        />
      </Section>

      <Section title="Notes, overviews, and implementation guides.">
        <div className="grid gap-3">
          <FilterChips
            label="Research track"
            value={topic}
            onChange={setTopic}
            options={topicOptions}
          />
          <FilterChips
            label="Document type"
            value={kind}
            onChange={setKind}
            options={kindOptions}
          />
        </div>
        {papers.length === 0 ? (
          <Empty className="mt-6 border">
            <EmptyHeader>
              <EmptyTitle>No documents in that slice.</EmptyTitle>
              <EmptyDescription>Choose another track or document type.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="outline"
                onClick={() => {
                  setTopic("all");
                  setKind("all");
                }}
              >
                Show all documents
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="mt-6 flex flex-col gap-3">
            {papers.map((paper) => (
              <li key={paper.slug}>
                <LinkItem
                  to={`/research/${paper.slug}`}
                  title={paper.title}
                  body={paper.practicalSummary}
                >
                  {[
                    ...new Set([
                      sentenceCase(paper.tag),
                      sentenceCase(paper.documentType.replaceAll("-", " ")),
                    ]),
                    paper.status,
                    sentenceCase(paper.date),
                    paper.readTime,
                  ].join(" · ")}
                </LinkItem>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Nested cases. Each one names the source it depends on."
        lede="These sit under /research/implementations. They are implementation readings, not extra benchmark claims."
      >
        <ul className="grid gap-3 md:grid-cols-2">
          {cases.map((item) => (
            <li key={item.slug} className="flex">
              <LinkItem
                to={`/research/implementations/${item.slug}`}
                title={item.title}
                body={item.summary}
              >
                {item.relatedTopics.map((name) => name.toUpperCase()).join(" · ")}
              </LinkItem>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Setup and claims, on this site.">
        <CopyGrid
          items={researchSources.map((source) => ({
            title: source.title,
            body: source.body,
            href: source.href,
          }))}
        />
      </Section>
      <PageClose
        next={[
          {
            to: "/research/implementations",
            label: "Implementation index",
            body: "The seven nested case studies.",
          },
          {
            to: "/developers",
            label: "Developers",
            body: "Run the gates that produce the evidence.",
          },
          { to: "/architecture", label: "Architecture", body: "Map topics onto the stack." },
        ]}
      />
    </RouteFrame>
  );
}
