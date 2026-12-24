import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { createFileRoute } from "@/framework/router";
import { CopyGrid, HeroAvailability, PageClose, PageHero, Section } from "@/components/site";
import { appSurfaces } from "@/lib/catalog";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/apps")({
  head: () =>
    pageHead(
      "Apps — Quesar surfaces",
      "In-browser orientations of MLAI apps: Abbey workspace, mobile vault, Quasar studio, Abbey bot, plugins, and more.",
    ),
  component: AppsPage,
});

function AppsPage() {
  return (
    <>
      <PageHero
        title={clientExperience.landingIntros.apps.title}
        lede={clientExperience.landingIntros.apps.lede}
      >
        <HeroAvailability source={clientExperience.landingIntros.apps.sources[0]}>
          {clientExperience.landingIntros.apps.availability}
        </HeroAvailability>
      </PageHero>
      <Section>
        <CopyGrid
          heading="h2"
          items={appSurfaces.map((app) => ({
            title: app.name,
            body: app.body,
            kicker: app.kicker,
            status: app.status,
            href: app.path,
          }))}
        />
      </Section>
      <PageClose
        primary={{ to: "/contact", label: "Discuss your project" }}
        secondary={[
          { to: "/architecture", label: "Architecture" },
          { to: "/docs", label: "Documentation" },
        ]}
        next={[
          { to: "/workspace", label: "Workspace", body: "Documents on this machine." },
          {
            to: "/console",
            label: "Console",
            body: "Sign in and save what is current versus not claimed.",
          },
          { to: "/developers", label: "Developers", body: "Live READMEs when GitHub answers." },
        ]}
      />
    </>
  );
}
