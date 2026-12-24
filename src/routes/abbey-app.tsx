import { createFileRoute } from "@/framework/router";
import {
  BulletSurface,
  CopyGrid,
  HeroStatus,
  PageClose,
  PageHero,
  RouteFrame,
  Section,
} from "@/components/site";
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

function AbbeyAppPage() {
  return (
    <RouteFrame>
      <PageHero eyebrow={abbeyBeta.name} title={abbeyApp.title} lede={abbeyApp.lede}>
        <HeroStatus status="development" note={abbeyBeta.release} />
        <div className="mt-8">
          <AbbeyBetaButton size="lg" />
        </div>
      </PageHero>
      <Section>
        <figure>
          <div className="grid items-center gap-6 md:grid-cols-[3fr_1fr]">
            <AppShot shot={abbeyShots.macToday} eager className="h-auto w-full rounded-xl" />
            <AppShot
              shot={abbeyShots.iphoneToday}
              eager
              className="mx-auto h-auto w-full max-w-56 rounded-3xl shadow-border"
            />
          </div>
          <figcaption className="mt-4 text-sm text-fg-subtle">
            Screenshots of the app in development, December 24, 2026. The beta may look different.
          </figcaption>
        </figure>
      </Section>
      <Section eyebrow="What it does" title="Talk, remember, make.">
        <CopyGrid items={abbeyApp.features} columns="sm:grid-cols-2 lg:grid-cols-3" />
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {abbeyApp.shots.map((shot) => (
            <AppShot key={shot.src} shot={shot} className="h-auto w-full rounded-xl" />
          ))}
        </div>
      </Section>
      <Section
        eyebrow="What answers you"
        title="You choose the model."
        lede="Each chat shows which one is answering. Only the on-device choices keep your messages on your device."
      >
        <CopyGrid items={abbeyApp.models} />
      </Section>
      <Section
        eyebrow="Privacy"
        title="No Abbey account."
        lede="We collect nothing through the app. Your chats stay on your device, in your own iCloud if you turn sync on, and with whichever model service you choose."
      >
        <div className="grid max-w-xl grid-cols-2 gap-6">
          {abbeyApp.phoneShots.map((shot) => (
            <AppShot
              key={shot.src}
              shot={shot}
              className="h-auto w-full rounded-3xl shadow-border"
            />
          ))}
        </div>
      </Section>
      <Section id="join" eyebrow="Join the beta" title="Four steps to try it.">
        <StepList steps={abbeyApp.join} />
        <div className="mt-8">
          <AbbeyBetaButton size="lg" />
        </div>
      </Section>
      <Section eyebrow="Before you install" title="What to know first.">
        <BulletSurface items={abbeyApp.limits} />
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
