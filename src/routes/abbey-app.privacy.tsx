import { createFileRoute } from "@/framework/router";
import { PageClose, PageHero, Section } from "@/components/site";
import { ArticleBody } from "@/components/site/article";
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
        title="Privacy in the app."
        lede={`For the Abbey AI app on iPhone, iPad and Mac. This website has its own policy. Last updated ${ABBEY_APP_UPDATED}.`}
        compact
      />
      <Section>
        <ArticleBody
          sections={abbeyAppPrivacy.map((section) => ({
            heading: section.title,
            paragraphs: [section.body],
          }))}
        />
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
