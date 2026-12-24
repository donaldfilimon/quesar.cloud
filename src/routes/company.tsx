import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { createFileRoute } from "@/framework/router";
import {
  CopyGrid,
  FaqList,
  HeroAvailability,
  PageClose,
  PageHero,
  Section,
} from "@/components/site";
import { StatusBadge } from "@/components/site/status-badge";
import { ProvLegend, ProvTag } from "@/components/site/prov-tag";
import { faqs, integrityRules } from "@/lib/mlai/categories/site-copy";
import { investor } from "@/lib/mlai/categories/investor";
import { site, type StatusKind } from "@/lib/site-identity";
import { statusCopy } from "@/lib/status-copy";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/company")({
  head: () =>
    pageHead(
      "Company — MLAI",
      "MLAI: founder-led AI engineering, source references, implementation boundaries, and proposed engagement scopes.",
    ),
  component: CompanyPage,
});

function CompanyPage() {
  return (
    <>
      <PageHero
        title={clientExperience.landingIntros.company.title}
        lede={clientExperience.landingIntros.company.lede}
      >
        <HeroAvailability source={clientExperience.landingIntros.company.sources[0]}>
          {clientExperience.landingIntros.company.availability}
        </HeroAvailability>
      </PageHero>

      <Section title="Who develops this.">
        <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
          <div className="flex flex-col gap-2 border-t pt-4">
            <h3 className="text-xl">MLAI</h3>
            <p className="text-muted-foreground">
              MLAI is the company brand used on this site. Its public pages provide orientation and
              source references.
            </p>
          </div>
          <div className="flex flex-col gap-2 border-t pt-4">
            <h3 className="text-xl">Donald Filimon</h3>
            <p className="text-muted-foreground">
              Founder and systems architect. Public work spans Rust, Swift, and TypeScript — ABI,
              WDBX, Abbey, Gama, and the company site. Motto used in internal docs: care first,
              clarity always, competence throughout.
            </p>
            <ul className="flex flex-col gap-2 pt-2">
              {investor.founder.map((row) => (
                <li key={row.k} className="flex flex-wrap items-center gap-2">
                  <span>{row.k}</span>
                  <ProvTag tag={row.tag} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section title="Why three, not one.">
        <p className="max-w-3xl text-2xl font-medium tracking-tight text-balance">{site.origin}</p>
      </Section>

      <Section
        title="Rules that cost more to break than any asset."
        lede="These are the site's integrity rules. Licensing statements refer to the named repository licenses; figures require a source and provenance tag."
      >
        <CopyGrid items={integrityRules} />
      </Section>

      <Section
        title="Labels are not interchangeable."
        lede="Current, Partial, Experimental, In development, Planned, and Research mean different things across this site. Planned functionality is never presented as shipping. Figures carry a separate provenance tag."
      >
        <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(statusCopy) as StatusKind[]).map((key) => (
            <div key={key} className="flex flex-col items-start gap-2 border-t pt-4">
              <dt>
                <StatusBadge status={key} />
              </dt>
              <dd className="text-muted-foreground">{statusCopy[key].meaning}</dd>
            </div>
          ))}
        </dl>
        <ProvLegend className="mt-8" />
      </Section>
      <Section title="Short answers. No borrowed benchmarks.">
        <FaqList items={faqs} />
      </Section>
      <Section title="Choose the right contact path.">
        <p className="max-w-[68ch] leading-7">
          Discuss a project through the contact form. The public static site requests an email draft
          in your email app; a configured server accepts and stores inquiries. Setup questions and
          patches belong with the source for the relevant product.
        </p>
      </Section>
      <PageClose
        primary={{ to: "/contact", label: "Discuss your project" }}
        secondary={[
          { to: "/source", label: "Source catalog" },
          { to: "/investors", label: "Investors" },
        ]}
        next={[
          { to: "/services", label: "Services", body: "How an engagement actually runs." },
          { to: "/developers", label: "Developers", body: "Public trees and gates." },
        ]}
      />
    </>
  );
}
