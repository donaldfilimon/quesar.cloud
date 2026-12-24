import { Badge } from "@/components/ui/badge";
import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { createFileRoute, Link } from "@/framework/router";
import {
  BulletList,
  HeroAvailability,
  PageClose,
  PageHero,
  Section,
  TruthList,
} from "@/components/site";
import { StepList } from "@/components/site/lab";
import { Button } from "@/components/ui/button";
import { EngineeringEngagements } from "@/components/site/engineering-engagements";
import { engagement, refusals, services } from "@/lib/mlai/categories/services";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/services")({
  head: () =>
    pageHead(
      "Services — MLAI engineering",
      "MLAI engineering services: audit, design, build, and harden AI systems that need traceability, private deployment, and operational control.",
    ),
  component: ServicesPage,
});

function ServicesPage() {
  return (
    <>
      <PageHero
        title={clientExperience.landingIntros.services.title}
        lede={clientExperience.landingIntros.services.lede}
      >
        <HeroAvailability source={clientExperience.landingIntros.services.sources[0]}>
          {clientExperience.landingIntros.services.availability}
        </HeroAvailability>
      </PageHero>

      <Section>
        <EngineeringEngagements />
      </Section>

      <Section title="Nine proposed engagement scopes.">
        <ul className="divide-y border-y">
          {services.map((service) => (
            <li
              key={service.title}
              className="grid gap-x-10 gap-y-4 py-8 lg:grid-cols-[2fr_3fr_auto] lg:items-start"
            >
              <h3 className="text-xl">{service.title}</h3>
              <div className="flex flex-col gap-4">
                <p>{service.description}</p>
                <BulletList items={service.outcomes} columns="text-muted-foreground" />
              </div>
              <Button asChild variant="outline" className="justify-self-start">
                <Link to="/contact" search={{ service: service.title }}>
                  Discuss this service
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        note={<Badge variant="secondary">Proposed engagement process</Badge>}
        title="Define the release evidence together."
        lede="These four proposed phases identify deliverables to agree for each project: a register, a harness, a baseline, and acceptance criteria."
      >
        <StepList steps={engagement} />
      </Section>

      <Section title="What we say no to.">
        <TruthList
          items={refusals.map((refusal) => ({ title: refusal.label, body: refusal.body }))}
        />
      </Section>
      <PageClose
        primary={{ to: "/contact", label: "Discuss your project" }}
        secondary={[{ to: "/architecture", label: "Read the architecture" }]}
        next={[
          {
            to: "/developers",
            label: "Developers",
            body: "What you can run without an engagement.",
          },
          {
            to: "/company",
            label: "Company",
            body: "Who develops this, and the site's integrity rules.",
          },
        ]}
      />
    </>
  );
}
