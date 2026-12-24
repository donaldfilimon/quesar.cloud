import { createFileRoute } from "@/framework/router";
import { useMemo, useState } from "react";
import { CopyGrid, FilterChips, PageClose, PageHero, RouteFrame, Section } from "@/components/site";
import { blog } from "@/lib/mlai/categories/blog";
import { blogRubrics } from "@/lib/mlai/pages";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const tagOptions = [
  { value: "all", label: "All notes" },
  ...[...new Set(blog.map((post) => post.tag))].map((tag) => ({ value: tag, label: tag })),
];

const title = "Blog — MLAI";
const description =
  "Engineering notes from MLAI: memory, personas, privacy, and runtime discipline.";

export const Route = createFileRoute("/blog")({
  head: () => ({
    ...pageHead(title, description),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/blog",
          title,
          description,
          blog.map((post) => ({ url: `/blog/${post.slug}`, name: post.title })),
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
  component: BlogPage,
});

function BlogPage() {
  const [tag, setTag] = useState("all");
  const posts = useMemo(
    () => (tag === "all" ? blog : blog.filter((post) => post.tag === tag)),
    [tag],
  );
  return (
    <RouteFrame>
      <PageHero
        title="Notes with their hedges left on."
        lede="Research notes for teams building serious AI systems: retrieval, autonomy, interface design, evaluation, and the discipline to move from experiments to reliable operations. If a figure appears, it is tagged or it does not ship."
      />
      <Section>
        <CopyGrid heading="h2" items={blogRubrics} columns="md:grid-cols-3" />
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
          <FilterChips label="Note tag" value={tag} onChange={setTag} options={tagOptions} />
          <Button asChild variant="link" className="px-0 text-link">
            <a href="/feed.xml">RSS feed</a>
          </Button>
        </div>
        <div className="mt-6">
          <CopyGrid
            heading="h2"
            columns="md:grid-cols-1"
            items={posts.map((post) => ({
              title: post.title,
              body: post.excerpt,
              kicker: `${post.tag} · ${post.date} · ${post.readTime}`,
              note: post.historical
                ? "Historical: the superseded Zig implementation"
                : post.author
                  ? `By ${post.author}`
                  : undefined,
              href: `/blog/${post.slug}`,
            }))}
          />
        </div>
      </Section>
      <PageClose
        next={[
          { to: "/research", label: "Research", body: "The longer notes with sources attached." },
          { to: "/changelog", label: "Changelog", body: "What moved, with dates." },
        ]}
      />
    </RouteFrame>
  );
}
