import { createFileRoute, Link } from "@/framework/router";
import { PageClose, PageHero, Section } from "@/components/site";
import { AppLink } from "@/components/site/app-link";
import { Button } from "@/components/ui/button";
import { startJourneys } from "@/lib/mlai/categories/product-journeys";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/get-started")({
  head: () =>
    pageHead(
      "Get started — Quesar",
      "Start journeys for research, Abbey, mobile, and Quasar without leaving this site.",
    ),
  component: GetStartedPage,
});

function GetStartedPage() {
  return (
    <>
      <PageHero
        title="What would you like to do?"
        lede="Read first, try a browser preview, or run the software from source. Choose a path to see what is available and what you need. The linked pages explain each surface; repository READMEs are the setup authority."
      />
      <Section>
        <div className="space-y-10">
          {startJourneys.map((journey) => (
            <article
              key={journey.id}
              id={journey.id}
              className="grid scroll-mt-32 gap-6 border-t border-border pt-8 lg:grid-cols-[1fr_2fr]"
            >
              <div>
                <h2 className="text-3xl tracking-tight">{journey.title}</h2>
                <p className="mt-3 text-sm text-link">{journey.availability}</p>
              </div>
              <div className="max-w-2xl">
                <p className="text-lg leading-relaxed text-foreground">{journey.description}</p>
                <h3 className="mt-5 font-medium text-foreground">Before you start</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  {journey.prerequisites}
                </p>
                <Button asChild className="mt-6">
                  <AppLink to={journey.href}>{journey.label}</AppLink>
                </Button>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-14 text-sm text-muted-foreground">
          Looking for the whole product family?{" "}
          <Link to="/products" className="text-link">
            Compare products
          </Link>
          .
        </p>
      </Section>
      <PageClose
        primary={{ to: "/docs/getting-started", label: "Docs: getting started" }}
        next={[
          {
            to: "/architecture",
            label: "Architecture",
            body: "Click a node for current versus not claimed.",
          },
          { to: "/apps", label: "Apps", body: "Working orientations of the shipping surfaces." },
        ]}
      />
    </>
  );
}
