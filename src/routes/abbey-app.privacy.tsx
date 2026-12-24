import { createFileRoute } from "@/framework/router";
import { PageClose, PageHero, Section, Surface } from "@/components/site";
import { ABBEY_APP_UPDATED, abbeyAppPrivacy } from "@/lib/mlai/categories/abbey-app";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/abbey-app/privacy")({
  head: () =>
    pageHead(
      "Abbey AI privacy policy",
      "What the Abbey AI app stores, where your messages go when you choose a model, and what MLAI collects through the app: nothing.",
    ),
  component: AbbeyAppPrivacyPage,
});

function AbbeyAppPrivacyPage() {
  return (
    <>
      <PageHero
        eyebrow="Abbey AI"
        title="Privacy in the app."
        lede={`For the Abbey AI app on iPhone, iPad and Mac. This website has its own policy. Last updated ${ABBEY_APP_UPDATED}.`}
        compact
      />
      <Section>
        <div className="grid max-w-3xl gap-4">
          {abbeyAppPrivacy.map((section) => (
            <Surface key={section.title}>
              <h2 className="font-display text-xl">{section.title}</h2>
              <p className="mt-3 text-base leading-relaxed text-fg-muted">{section.body}</p>
            </Surface>
          ))}
        </div>
      </Section>
      <PageClose
        primary={{ to: "/abbey-app/support", label: "App support" }}
        secondary={[
          { to: "/abbey-app", label: "About Abbey AI" },
          { to: "/privacy", label: "Website privacy" },
        ]}
      />
    </>
  );
}
