import { createFileRoute, Link } from "@/framework/router";
import { QuasarStudio } from "@/components/apps/quasar-studio";
import {
  CodeBlock,
  CopyGrid,
  DataTable,
  HeroAvailability,
  PageClose,
  PageHero,
  Section,
  StepList,
} from "@/components/site";
import { StatusBadge } from "@/components/site/status-badge";
import { Button } from "@/components/ui/button";
import { quesarSurfaces, quesarWhat } from "@/lib/mlai/categories/surfaces";
import { ogImage } from "@/lib/og-image";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/quesar")({
  head: () =>
    pageHead(
      "Quesar — model vision and assistant systems",
      "Quesar is the model vision for Abbey, Aviva, and the assistant ecosystem. Explore current source, public orientation, and separately configured tools.",
      ogImage("quesar"),
    ),
  component: QuesarPage,
});

function QuesarPage() {
  return (
    <>
      <PageHero
        title="Research toward a shared model layer."
        lede="Quesar is the model vision for Abbey, Aviva, and the assistant ecosystem. Explore the research direction alongside the source and tools available today."
      >
        <HeroAvailability>
          <StatusBadge status="partial" className="mr-2 align-middle" />
          Public orientation and a signed-in console are current. A trained Quesar foundation model,
          training results, and hosted assistant sessions remain unqualified here.
        </HeroAvailability>
      </PageHero>

      <Section
        title="A system you can place, inspect, and bound."
        lede="Quesar exists because intelligence that forgets you at the end of every session is not a foundation you can build on — and intelligence that requires you to surrender memory to a remote cluster is not a foundation you should have to accept."
      >
        <CopyGrid items={quesarWhat} />
      </Section>

      <Section
        title="Quesar names the model vision. Quasar is the local builder."
        lede="They are not interchangeable. This repository keeps the builder service at sidecars/quasar-service and its screens at /quasar/sites; the website is this app."
      >
        <CopyGrid
          items={[
            {
              title: "Quesar",
              body: "A long-term model direction for Abbey, Aviva, and related assistants, with public research and source to inspect. This site provides orientation and does not run model training.",
            },
            {
              title: "Quasar",
              body: "A local website builder with a Bun service and browser client: pair with an exact service origin, configure generation, and preview a generated Next.js project on your machine. Hosted deployment and live-provider acceptance remain separate.",
            },
          ]}
        />
      </Section>

      <Section
        title="Four parts. Preview means next dev on your machine."
        lede="From the integration README. Unit suite is not a live Anthropic generation."
      >
        <StepList
          steps={[
            {
              title: "packages/shared",
              body: "TypeScript types and zod schemas shared by the service and the Expo app — Site, GenerationEvent, PreviewStatus, request bodies.",
            },
            {
              title: "sidecars/quasar-service",
              body: "Local Bun service (default port 4700): registry, path guard, site filesystem tools, generation engine, scaffolder, preview manager.",
            },
            {
              title: "templates/next-site",
              body: "A buildable, checked-in Next.js 16 + Tailwind v4 starter, copied per-site as the generation baseline. Own lockfile, outside the root workspace.",
            },
            {
              title: "/quasar screens",
              body: "Sites, new site, site detail with live events and preview, and settings, in this app. They call the local service from your browser. There is no deploy step in v1.",
            },
          ]}
        />
        <div className="mt-6">
          <CodeBlock
            label="sidecars/quasar-service"
            code={`bun run --cwd sidecars/quasar-service start
# pair the browser with the operator-owned service token
# see sidecars/quasar-service/README.md`}
          />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/quasar/sites">Open your sites</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/quasar/new">New site</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/quasar/settings">Service settings</Link>
          </Button>
        </div>
        <div className="mt-10">
          <QuasarStudio />
        </div>
      </Section>

      <Section title="What exists in public source today.">
        <DataTable
          rows={quesarSurfaces}
          rowKey={(row) => row.surface}
          columns={[
            {
              header: "Surface",
              cell: (row) => <span className="font-medium">{row.surface}</span>,
            },
            { header: "Role", className: "text-muted-foreground", cell: (row) => row.role },
            { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          ]}
        />
        <p className="mt-6 max-w-[68ch] text-muted-foreground">
          Builder data and generation requests require a pairing token bound to the service origin.
          Remote service origins require HTTPS. In-browser studio above. Setup notes:{" "}
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="text-link underline underline-offset-4"
          >
            getting started
          </Link>
          .
        </p>
      </Section>

      <Section title="Inspect the layers.">
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/architecture">Architecture</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/platform">Platform</Link>
          </Button>
        </div>
      </Section>
      <PageClose
        next={[
          { to: "/wdbx", label: "WDBX", body: "The memory substrate under the product." },
          { to: "/abi", label: "ABI", body: "Nightly Rust orchestration." },
        ]}
      />
    </>
  );
}
