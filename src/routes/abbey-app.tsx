import { createFileRoute } from "@/framework/router";
import { AbbeyWindow } from "@/components/abbey-app/abbey-window";
import { DemoProvider } from "@/components/abbey-app/demo-provider";
import { BulletList, HeroStatus, PageClose, RouteFrame, Section } from "@/components/site";
import { StepList } from "@/components/site/lab";
import { AbbeyBetaButton, AppShot } from "@/components/site/abbey-beta";
import { abbeyBeta, abbeyShots } from "@/lib/abbey-beta";
import { abbeyApp } from "@/lib/mlai/categories/abbey-app";
import { ogImage } from "@/lib/og-image";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/abbey-app")({
  head: () =>
    pageHead(
      "Abbey AI — chat app for iPhone, iPad and Mac",
      "Abbey AI is in open TestFlight beta: three personas, memories you choose, and things you can use. Answers on your device by default.",
      ogImage("abbey-app"),
    ),
  component: AbbeyAppPage,
});

/** The app window comes first. Below it are real screenshots, and the same steps and limits it gives. */
function AbbeyAppPage() {
  return (
    <RouteFrame>
      <DemoProvider>
        <AbbeyWindow />
      </DemoProvider>
      <Section
        title="The app itself."
        lede="The window above is a web version you can try. These are screenshots of the app in development, taken December 24, 2026. The beta may look different."
      >
        <div className="grid items-center gap-6 md:grid-cols-[3fr_1fr]">
          <AppShot shot={abbeyShots.macToday} className="h-auto w-full rounded-xl" />
          <AppShot
            shot={abbeyShots.iphoneToday}
            className="mx-auto h-auto w-full max-w-56 rounded-3xl ring-1 ring-border"
          />
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {abbeyApp.shots.map((shot) => (
            <AppShot key={shot.src} shot={shot} className="h-auto w-full rounded-xl" />
          ))}
        </div>
        <div className="mt-6 grid max-w-xl grid-cols-2 gap-6">
          {abbeyApp.phoneShots.map((shot) => (
            <AppShot
              key={shot.src}
              shot={shot}
              className="h-auto w-full rounded-3xl ring-1 ring-border"
            />
          ))}
        </div>
      </Section>
      <Section id="join" title="Four steps to try it.">
        <HeroStatus status="development" note={abbeyBeta.release} />
        <div className="mt-8">
          <StepList steps={abbeyApp.join} />
        </div>
        <div className="mt-8">
          <AbbeyBetaButton size="lg" />
        </div>
      </Section>
      <Section title="What to know first.">
        <BulletList items={abbeyApp.limits} />
      </Section>
      <PageClose
        secondary={[
          { to: "/abbey-app/privacy", label: "App privacy" },
          { to: "/abbey-app/support", label: "App support" },
        ]}
        next={[
          { to: "/abbey", label: "Abbey", body: "The assistant and command line behind the name." },
          { to: "/products", label: "Products", body: "Everything else MLAI is building." },
        ]}
      />
    </RouteFrame>
  );
}
