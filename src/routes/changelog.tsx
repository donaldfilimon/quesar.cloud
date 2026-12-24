import { createFileRoute } from "@/framework/router";
import { PageClose, PageHero, Section } from "@/components/site";
import { ChevronDownIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { changelog } from "@/lib/mlai/categories/changelog";
import type { Changelog } from "@/lib/mlai/schemas";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/changelog")({
  head: () =>
    pageHead(
      "Changelog — Quesar",
      "Release history for Quesar and the MLAI stack: the Rust-era milestones, with the superseded Zig history kept as an archive.",
    ),
  component: ChangelogPage,
});

function Entries({ entries }: { entries: Changelog }) {
  return (
    <ol className="flex flex-col gap-14">
      {entries.map((entry) => (
        <li
          key={entry.version}
          id={entry.version}
          className="grid scroll-mt-20 gap-x-10 gap-y-3 border-t pt-6 md:grid-cols-[12rem_minmax(0,1fr)]"
        >
          <p className="flex gap-3 text-muted-foreground md:flex-col md:gap-0.5">
            <span className="font-medium text-foreground">{entry.version}</span>
            <time dateTime={entry.date}>{entry.date}</time>
          </p>
          <div className="flex flex-col gap-5">
            <h3 className="text-xl">{entry.title}</h3>
            <ul className="flex max-w-[72ch] flex-col gap-4">
              {entry.items.map((item) => (
                <li
                  key={item.text}
                  className="flex flex-col items-start gap-1.5 sm:flex-row sm:gap-4"
                >
                  <Badge variant="secondary" className="mt-0.5 sm:min-w-24">
                    {item.cat}
                  </Badge>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ChangelogPage() {
  const current = changelog.filter((entry) => entry.era === "rust");
  const archive = changelog.filter((entry) => entry.era === "zig");
  return (
    <>
      <PageHero
        title="Milestones, not a marketing calendar."
        lede="Versions are presentation-layer markers, not published package versions. Dates are the day the work landed. Each entry states only what the source trees implement."
      />
      <Section title="The Rust tree">
        <Entries entries={current} />
      </Section>
      <Section
        title="Before the Rust rewrite"
        lede="These entries describe the superseded Zig implementation. They are kept for provenance and are not current build or source guidance."
      >
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="group/archive">
              Show the {archive.length} Zig-era entries
              <ChevronDownIcon
                data-icon="inline-end"
                className="group-aria-expanded/archive:rotate-180"
              />
            </Button>
          </CollapsibleTrigger>
          {/* Always in the page, so links to an old entry and crawlers still find it. */}
          <CollapsibleContent forceMount className="mt-8 data-[state=closed]:hidden">
            <Entries entries={archive} />
          </CollapsibleContent>
        </Collapsible>
      </Section>
      <PageClose
        primary={{ to: "/docs", label: "Docs" }}
        next={[
          { to: "/developers", label: "Developers", body: "The tree these milestones describe." },
        ]}
      />
    </>
  );
}
