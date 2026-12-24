import { ChevronRightIcon } from "lucide-react";
import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { createFileRoute, Link } from "@/framework/router";
import {
  DataTable,
  HeroAvailability,
  PageClose,
  PageHero,
  PersonaGrid,
  Section,
  SpecList,
} from "@/components/site";
import { StatusBadge } from "@/components/site/status-badge";
import { HomeControlPlane, HomeProductBoundary } from "@/components/site/home-sections";
import { integrationApps } from "@/lib/mlai/categories/site-copy";
import { layers } from "@/lib/mlai/categories/architecture";
import { wdbxSpecs } from "@/lib/mlai/categories/abi-runtime";
import { ogImage } from "@/lib/og-image";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/platform")({
  head: () =>
    pageHead(
      "Platform — three layers, one chip",
      "Explore trace, control, evaluation, and runtime capabilities alongside the layers underneath them.",
      ogImage("platform"),
    ),
  component: PlatformPage,
});

function PlatformPage() {
  return (
    <>
      <PageHero
        title={clientExperience.landingIntros.platform.title}
        lede={clientExperience.landingIntros.platform.lede}
      >
        <HeroAvailability source={clientExperience.landingIntros.platform.sources[0]}>
          {clientExperience.landingIntros.platform.availability}
        </HeroAvailability>
      </PageHero>

      <Section title="Bottom to top.">
        <ol className="divide-y border-y">
          {layers.map((layer) => (
            <li key={layer.name}>
              <Link
                to={layer.href}
                className="group grid gap-x-10 gap-y-2 py-6 no-underline sm:grid-cols-[9rem_1fr_auto] sm:items-baseline"
              >
                <span className="text-muted-foreground">{layer.layer}</span>
                <span className="flex flex-col gap-1.5">
                  <h3 className="text-2xl group-hover:underline">{layer.name}</h3>
                  <span className="max-w-2xl text-muted-foreground">{layer.body}</span>
                </span>
                <ChevronRightIcon
                  className="hidden size-5 self-center text-muted-foreground sm:block"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        title="Independent gates. One repository."
        lede="quesar.cloud is the current site and contains the local service clients, sidecars, and native shell. Each needs its own verification; a green web gate does not prove device behavior."
      >
        <DataTable
          rows={integrationApps}
          rowKey={(row) => row.path}
          columns={[
            { header: "Path", className: "font-mono", cell: (row) => row.path },
            { header: "Purpose", className: "text-muted-foreground", cell: (row) => row.purpose },
            { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          ]}
        />
      </Section>

      <Section
        title="Two color axes. Do not mix them."
        lede="Product accents: WDBX cyan, ABI violet, Abbey emerald. Persona colors: Abbey emerald, Aviva violet, Abi cyan. The ABI product is violet; the Abi persona is cyan."
      >
        <PersonaGrid />
      </Section>

      <Section
        title="What the active crate actually sets."
        lede="Sourced from the Rust substrate. Not a scoreboard."
      >
        <SpecList rows={wdbxSpecs} />
      </Section>

      <Section title="Gama is not Quesar.">
        <p className="max-w-[68ch]">
          Gama is a modular declarative Swift UI framework with TUI, Apple, WebAssembly, and embed
          backends. It lives at{" "}
          <Link to="/gama" className="text-link underline underline-offset-4">
            Gama
          </Link>
          . It is not a Quesar product, not an Abbey runtime, and not evidence of a shipped spatial
          engine.
        </p>
      </Section>
      <HomeControlPlane />
      <HomeProductBoundary />
      <PageClose
        primary={{ to: "/contact", label: "Discuss your project" }}
        secondary={[
          { to: "/architecture", label: "Architecture" },
          { to: "/quesar", label: "Quesar" },
        ]}
        next={[
          { to: "/abi", label: "ABI", body: "Nightly Rust orchestration." },
          { to: "/abbey", label: "Abbey", body: "The claims-honest companion." },
        ]}
      />
    </>
  );
}
