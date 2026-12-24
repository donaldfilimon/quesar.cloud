import { createFileRoute } from "@/framework/router";
import { CopyGrid, HeroStatus, PageClose, PageHero, Section } from "@/components/site";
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
        <div className="mt-8 overflow-hidden rounded-[24px] bg-card p-6 ring-1 ring-border">
          <p className="text-xs text-link">Window</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr]">
            <div className="rounded-lg bg-background p-3 font-mono text-xs text-muted-foreground">
              Threads · Claims · Memory
            </div>
            <div className="rounded-lg bg-background p-4 text-sm text-muted-foreground">
              Browser illustration of companion chrome: threads, claims, and memory.
            </div>
          </div>
        </div>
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
