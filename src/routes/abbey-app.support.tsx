import { createFileRoute } from "@/framework/router";
import { PageClose, PageHero, Section, TruthList } from "@/components/site";
import { AbbeyBetaButton } from "@/components/site/abbey-beta";
import { Button } from "@/components/ui/button";
import { abbeyAppSupport } from "@/lib/mlai/categories/abbey-app";
import { pageHead } from "@/lib/seo";
import { site } from "@/lib/site-identity";

export const Route = createFileRoute("/abbey-app/support")({
  head: () =>
    pageHead(
      "Abbey AI support",
      "Help with the Abbey AI beta on iPhone, iPad and Mac: joining, choosing a model, sync, deleted chats, and how to reach us.",
    ),
  component: AbbeyAppSupportPage,
});

function AbbeyAppSupportPage() {
  return (
    <>
      <PageHero
        title="Help with the app."
        lede={`Write to ${site.contact.email}. Say which device you use, its system version, and what happened. Leave out anything private.`}
        compact
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild>
            <a href={`mailto:${site.contact.email}?subject=Abbey%20AI%20support`}>Email support</a>
          </Button>
        </div>
      </PageHero>
      <Section title="Common questions">
        <TruthList items={abbeyAppSupport.map((item) => ({ title: item.q, body: item.a }))} />
        <div className="mt-8">
          <AbbeyBetaButton />
        </div>
      </Section>
      <PageClose
        primary={{ to: "/abbey-app", label: "About Abbey AI" }}
        secondary={[{ to: "/abbey-app/privacy", label: "App privacy" }]}
      />
    </>
  );
}
