import { createFileRoute } from "@/framework/router";
import { PageClose, PageHero, Section } from "@/components/site";
import { StatusBadge } from "@/components/site/status-badge";
import { LEGAL_UPDATED, securitySections } from "@/lib/mlai/pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/security")({
  head: () =>
    pageHead(
      "Security — Quesar / MLAI",
      "Security posture for MLAI and Quesar: claim-honest language, local trust boundaries, and documented hazards.",
    ),
  component: SecurityPage,
});

function SecurityPage() {
  return (
    <>
      <PageHero
        title="Responsible language. Documented hazards."
        lede="We do not describe Quesar as 100% private, completely secure, military-grade, or unhackable. Security claims track source, tests, and operator choices."
      />
      <Section
        title="Controls, as implemented."
        lede={`Last updated ${LEGAL_UPDATED}. Each control is labeled with its status; nothing below is a certification claim.`}
      >
        <ol className="flex max-w-3xl flex-col gap-10">
          {securitySections.map((section, index) => (
            <li key={section.title} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <h2 className="text-xl">
                  {index + 1}. {section.title}
                </h2>
                <StatusBadge status={section.status} />
              </div>
              <p className="leading-7">{section.body}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="What we will say">
        <ul className="flex max-w-[68ch] list-disc flex-col gap-3 pl-5 leading-7 marker:text-input">
          <li>
            Ed25519 signatures and SHA-256 content addressing are used on WDBX transaction and
            segment objects where implemented.
          </li>
          <li>
            ABI workers describe authenticated, audience-bound admission with finite leases and
            replay resistance as contracts — not as a deployed cluster.
          </li>
          <li>
            Abbey daemon authentication uses a local bearer token on a Unix socket when that surface
            is run.
          </li>
          <li>
            GPU capability reporting is honest about missing kernels rather than implying
            acceleration that is not linked.
          </li>
        </ul>
      </Section>
      <Section title="What we will not say">
        <ul className="flex max-w-[68ch] list-disc flex-col gap-3 pl-5 leading-7 marker:text-input">
          <li>That the reference cluster protocol is production sharding.</li>
          <li>That FHE reference paths, AES/RBAC, or key rotation are complete products.</li>
          <li>That the local site builder is safe to expose beyond a trusted LAN.</li>
          <li>
            That storing a record makes it true, or that a signature makes a deployment federated.
          </li>
        </ul>
      </Section>
      <PageClose
        primary={{ to: "/contact", label: "Contact" }}
        next={[
          {
            to: "/privacy",
            label: "Privacy",
            body: "What this site stores, and what it does not.",
          },
        ]}
      />
    </>
  );
}
