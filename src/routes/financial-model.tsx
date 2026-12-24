import { createFileRoute } from "@/framework/router";
import { CopyGrid, PageClose, PageHero, Section, StatGrid } from "@/components/site";
import { investor } from "@/lib/mlai/categories/investor";
import { ProvTag } from "@/components/site/prov-tag";
import { ThreeStatementModelDemo } from "@/components/demos/three-statement-model-demo";
import { about } from "@/lib/mlai/categories/about";

export const Route = createFileRoute("/financial-model")({
  head: () => ({
    meta: [
      { title: "Financial model — MLAI" },
      {
        name: "description",
        content:
          "Unit-economics targets and ARR projection, every figure tagged, plus an interactive three-statement model on illustrative sample data for a fictional company.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FinancialModelPage,
});

function FinancialModelPage() {
  return (
    <>
      <PageHero
        title="Targets, written as targets."
        lede="ARR, unit economics, and TAM figures on this page are tagged. Do not cite them as bookings."
      >
        <div className="mt-6">
          <ProvTag tag="target" />
        </div>
      </PageHero>
      <Section title="Why on-device changes the cost curve.">
        <CopyGrid
          columns="md:grid-cols-3"
          items={about.investorThesis.map((card) => ({
            title: card.title,
            body: card.description,
          }))}
        />
      </Section>
      <Section title="Projection, not revenue.">
        <StatGrid
          columns="grid-cols-2 sm:grid-cols-5"
          cells={investor.arr.map((row) => ({
            k: row.year,
            v: `$${row.v}M`,
            tag: "target" as const,
          }))}
        />
      </Section>
      <Section
        id="three-statement-model"
        title="The model recalculates itself."
        lede="An integrated three-statement model (income statement, balance sheet and cash flow) wired together in the browser. Flip the scenario and every projected line re-derives from the assumption drivers; cash is the cash-flow plug, so assets = liabilities + equity holds in every case. The figures are illustrative sample data for a fictional company, not Quesar's or MLAI's financials."
      >
        <ThreeStatementModelDemo />
      </Section>
      <PageClose
        primary={{ to: "/investors", label: "Investor notes" }}
        next={[
          { to: "/company", label: "Company", body: "Registration-level facts beside the model." },
        ]}
      />
    </>
  );
}
