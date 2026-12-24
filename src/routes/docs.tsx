import { ChevronRightIcon } from "lucide-react";
import { createFileRoute, Link } from "@/framework/router";
import { PageClose, PageHero, RouteFrame, Section } from "@/components/site";
import { DocSidebar } from "@/components/site/doc-nav";
import { DocsHub } from "@/components/site/docs-hub";
import { docs } from "@/lib/mlai/categories/docs";
import { ogImage } from "@/lib/og-image";
import { pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const title = "Docs — Quesar, ABI, WDBX";
const description =
  "Documentation for Quesar and ABI: getting started, runtime, personas, WDBX, MCP, and evidence.";

export const Route = createFileRoute("/docs")({
  head: () => ({
    ...pageHead(title, description, ogImage("docs")),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/docs",
          title,
          description,
          docs.map((doc) => ({ url: `/docs/${doc.slug}`, name: doc.title })),
        ),
      ),
    ],
  }),
  component: DocsPage,
});

function readingMinutes(doc: (typeof docs)[number]) {
  const words = doc.body
    .flatMap((section) => [...(section.paragraphs ?? []), ...(section.list ?? [])])
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function DocsPage() {
  return (
    <RouteFrame>
      <PageHero
        title="Start with the source. Stay on the site."
        lede="Sidebar, search, and articles are the same corpus. Setup commands are copied from READMEs. A successful gate is evidence for that checkout — not for a hosted product."
      />
      <Section>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <DocSidebar />
          <div className="flex min-w-0 flex-col gap-16">
            <ul className="divide-y border-y">
              {docs.map((doc) => (
                <li key={doc.slug} id={doc.slug} className="scroll-mt-20">
                  <Link
                    to="/docs/$slug"
                    params={{ slug: doc.slug }}
                    className="group flex items-start justify-between gap-6 py-5 no-underline"
                  >
                    <span className="flex flex-col gap-1.5">
                      <h2 className="text-lg group-hover:underline">{doc.title}</h2>
                      <span className="max-w-[66ch] text-muted-foreground">{doc.description}</span>
                      <span className="text-sm text-muted-foreground">
                        {doc.group} · {readingMinutes(doc)} min read
                      </span>
                    </span>
                    <ChevronRightIcon
                      className="mt-1 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
            <DocsHub />
          </div>
        </div>
      </Section>
      <PageClose
        primary={{ to: "/get-started", label: "Get started" }}
        next={[
          { to: "/architecture", label: "Architecture", body: "The same layers, as a diagram." },
          { to: "/developers", label: "Developers", body: "Live READMEs when GitHub answers." },
        ]}
      />
    </RouteFrame>
  );
}
