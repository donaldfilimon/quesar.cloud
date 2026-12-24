import { createFileRoute } from "@/framework/router";
import { CopyGrid, HeroStatus, PageClose, PageHero, Section } from "@/components/site";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/companion")({
  head: () =>
    pageHead(
      "Abbey Companion — Quesar",
      "Browser illustration of companion concepts: threads, claims, and memory. The native app for iPhone, iPad and Mac is Abbey AI, in open TestFlight beta.",
    ),
  component: CompanionPage,
});

function CompanionPage() {
  return (
    <>
      <PageHero
        title="Explore a companion interface."
        lede="A browser illustration of companion concepts. For the native app on iPhone, iPad and Mac, see Abbey AI, in open TestFlight beta."
      >
        <HeroStatus status="partial" />
      </PageHero>
      <Section>
        <CopyGrid
          heading="h2"
          items={[
            {
              title: "Illustrated local records",
              body: "Explore the record organization shown in this browser illustration.",
            },
            {
              title: "Illustrated companion interface",
              body: "Inspect the companion concepts presented here: threads, claims, and memory.",
            },
            {
              title: "Product boundary",
              body: "This page only illustrates the ideas. Abbey AI is the native app, with its own page, privacy policy and support.",
            },
          ]}
          columns="md:grid-cols-3"
        />
        <figure className="mt-12">
          <div
            aria-hidden="true"
            className="grid overflow-hidden rounded-xl border bg-card sm:grid-cols-[12rem_1fr]"
          >
            <div className="flex gap-1 border-b p-3 sm:flex-col sm:border-r sm:border-b-0">
              {["Threads", "Claims", "Memory"].map((name, index) => (
                <span
                  key={name}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-sm",
                    index ? "text-muted-foreground" : "bg-muted font-medium",
                  )}
                >
                  {name}
                </span>
              ))}
            </div>
            <div className="flex min-h-64 flex-col justify-end gap-3 p-4">
              <span className="h-9 w-3/5 self-end rounded-xl bg-muted" />
              <span className="h-20 w-4/5 rounded-xl border" />
              <span className="mt-4 h-10 rounded-lg border bg-background" />
            </div>
          </div>
          <figcaption className="mt-3 text-muted-foreground">
            Browser illustration of companion chrome: threads, claims, and memory.
          </figcaption>
        </figure>
      </Section>
      <PageClose
        primary={{ to: "/abbey-app", label: "See the Abbey AI app" }}
        secondary={[{ to: "/abbey-bot", label: "Abbey bot" }]}
        next={[
          { to: "/mobile", label: "Mobile", body: "The handheld vault orientation." },
          { to: "/apps", label: "Apps", body: "Every surface, in this site." },
        ]}
      />
    </>
  );
}
