import { Badge } from "@/components/ui/badge";
import { createFileRoute, Link, notFound } from "@/framework/router";
import { MathArticleBody } from "@/components/site/math-article";
import { Callout } from "@/components/site/lab";
import { PageClose, PageHero, Section } from "@/components/site";
import { Button } from "@/components/ui/button";
import { blog } from "@/lib/mlai/categories/blog";
import { blogPostingLd, jsonLdScript } from "@/lib/mlai/structured-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/blog/$slug")({
  // `blog` is only referenced from `loader` and `component`, which share one lazy
  // chunk; `head` reads loaderData so the dataset stays out of the main bundle.
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const post = blog.find((item) => item.slug === params.slug);
    if (!post) throw notFound();
    return { title: post.title, excerpt: post.excerpt, ld: blogPostingLd(post) };
  },
  head: ({ loaderData }) => ({
    ...pageHead(
      `${loaderData?.title ?? "Note"} — Blog`,
      loaderData?.excerpt ?? "MLAI engineering note.",
    ),
    scripts: loaderData ? [jsonLdScript(loaderData.ld)] : [],
  }),
  component: BlogPost,
});

function BlogPost() {
  const { slug } = Route.useParams();
  const index = blog.findIndex((item) => item.slug === slug);
  const post = blog[index];
  if (!post) throw notFound();
  const next = blog[(index + 1) % blog.length];
  return (
    <>
      <PageHero title={post.title} lede={post.excerpt}>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{post.tag}</Badge>
          <span>{post.date}</span>
          <span>{post.readTime}</span>
          {post.author ? <span>By {post.author}</span> : null}
        </div>
      </PageHero>
      <Section>
        {post.historical ? (
          // `data-historical-page` keeps the status on this post's llms.txt line (scripts/llms-txt.ts).
          <div data-historical-page="">
            <Callout label="Historical" className="mb-10 max-w-3xl">
              {post.historical}
            </Callout>
          </div>
        ) : null}
        <MathArticleBody sections={post.body} />
        <div className="mt-14 flex max-w-3xl flex-wrap items-center justify-between gap-6 border-t border-border pt-8">
          <Button asChild>
            <Link to="/contact">Talk to our engineers</Link>
          </Button>
          {next && next.slug !== post.slug ? (
            <Link to="/blog/$slug" params={{ slug: next.slug }} className="text-right no-underline">
              <span className="block text-xs text-muted-foreground">Next note</span>
              <span className="mt-1 block text-lg text-foreground hover:underline">
                {next.title}
              </span>
            </Link>
          ) : null}
        </div>
      </Section>
      <PageClose
        primary={{ to: "/blog", label: "All notes" }}
        next={[{ to: "/research", label: "Research", body: "The papers these notes sit beside." }]}
      />
    </>
  );
}
