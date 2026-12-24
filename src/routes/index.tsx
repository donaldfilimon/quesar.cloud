import { createFileRoute, Link } from "@/framework/router";
import type { ReactNode } from "react";
import { AbbeyBetaButton, AppShot } from "@/components/site/abbey-beta";
import { StatusBadge } from "@/components/site/status-badge";
import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { CatalogExplorer } from "@/components/site/catalog-explorer";
import { Trailer } from "@/components/site/trailer";
import { Button } from "@/components/ui/button";
import { abbeyBeta, abbeyShots } from "@/lib/abbey-beta";
import { site } from "@/lib/site-identity";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { homeVision } from "@/lib/home-vision";
import "@/components/site/home-vision.css";

const HOME_TITLE = `Quesar by ${site.company}: Private AI operations`;
const HOME_DESCRIPTION =
  "AI engineering engagements for traceable retrieval, bounded agent workflows, and private deployment.";

export const Route = createFileRoute("/")({
  head: () => pageHead(HOME_TITLE, HOME_DESCRIPTION),
  component: Home,
});

function Home() {
  return (
    <>
      <Hero />
      <Row
        id="abbey-app"
        index="01"
        label="Abbey AI · open beta"
        title={abbeyBeta.home.title}
        lede={abbeyBeta.home.lede}
        wide
      >
        <div className="grid items-center gap-8 md:grid-cols-[3fr_1fr]">
          <AppShot shot={abbeyShots.macToday} className="h-auto w-full rounded-xl" />
          <AppShot
            shot={abbeyShots.iphoneToday}
            className="mx-auto h-auto w-full max-w-56 rounded-3xl shadow-border"
          />
        </div>
        <ul className="mt-8 grid gap-3 text-base text-fg-muted md:grid-cols-3">
          {abbeyBeta.home.points.map((point) => (
            <li key={point} className="border-t border-border pt-3">
              {point}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <AbbeyBetaButton size="lg" />
          <Button asChild variant="secondary" size="lg">
            <Link to="/abbey-app">See what it does</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-fg-subtle">
          {abbeyBeta.release} Screenshots show the app in development.
        </p>
      </Row>
      <section className="vision-belief border-b border-border" aria-labelledby="belief-title">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <h2
            id="belief-title"
            className="font-display text-3xl leading-tight tracking-tight sm:text-4xl"
          >
            {homeVision.belief.title}
          </h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-fg-muted">
            {homeVision.belief.body}
          </p>
        </div>
      </section>
      <Row
        id="ecosystem"
        index="02"
        label="The MLAI ecosystem"
        title="Distinct roles. One inspectable architecture."
        wide
        lede="Abbey, Aviva, and Abi are persona roles in ABI. WDBX supplies the memory substrate. Read each implementation boundary before integrating."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {homeVision.ecosystem.map((product) => (
            <article
              key={product.name}
              className={`vision-product vision-product-${product.tone} vision-rise bp-frame`}
            >
              <StatusBadge status={product.status} />
              <h3 className="mt-6 font-display text-3xl tracking-tight">{product.name}</h3>
              <p className="vision-product-role mt-2 text-sm font-medium">{product.role}</p>
              <p className="mt-5 text-base leading-relaxed text-fg-muted">{product.body}</p>
              <p className="mt-4 text-sm leading-relaxed text-fg-subtle">{product.boundary}</p>
              <Link
                to={product.href}
                className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-accent"
              >
                Explore {product.name} →
              </Link>
            </article>
          ))}
        </div>
        <Link
          to="/architecture"
          className="mt-8 inline-flex min-h-11 items-center text-sm font-medium text-accent"
        >
          Inspect the architecture →
        </Link>
      </Row>
      <Row
        id="catalog"
        index="03"
        label="Catalog explorer"
        title="Ask the architecture without inventing a model."
        lede="Lexical search over the on-site nodes, with local persona scoring. Live streaming desks stay on the signed-in server deployment."
      >
        <CatalogExplorer />
      </Row>
      <Row
        id="film"
        index="04"
        label="The film"
        title="See the direction. Inspect the evidence."
        lede={clientExperience.landingIntros.showcase.availability}
      >
        <Trailer />
        <Link to="/showcase" className="mt-5 inline-block text-accent">
          Watch the trailer editions →
        </Link>
      </Row>
      <Row
        id="builders"
        index="05"
        label="For builders"
        title={homeVision.developer.title}
        lede={homeVision.developer.body}
      >
        <div className="vision-code bp-frame">
          <p className="bp-frame-head">
            <span>Local CLI example</span>
            <span className="bp-note">requires ABI source setup</span>
          </p>
          <pre className="overflow-x-auto p-5 text-sm leading-7 sm:p-6">
            <code>{homeVision.developer.code}</code>
          </pre>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/developers" className="inline-flex min-h-11 items-center text-accent">
            Read the developer path →
          </Link>
          <Link to="/research" className="inline-flex min-h-11 items-center text-accent">
            Visit the research library →
          </Link>
          <Link to="/source" className="inline-flex min-h-11 items-center text-accent">
            Explore repositories →
          </Link>
        </div>
      </Row>
      <Row
        id="engagements"
        index="06"
        label="Services"
        title="Choose the next engineering decision."
        lede="Define a private AI engagement around retrieval, tool permissions, deployment topology, and evaluation."
        wide
      >
        <div className="grid gap-4 md:grid-cols-3">
          {clientExperience.engagementPaths.map((path) => (
            <article key={path.id} className="bp-frame flex flex-col p-6">
              <StatusBadge status={path.status} />
              <h3 className="mt-4 font-display text-2xl">{path.title}</h3>
              <p className="mt-3 text-base leading-relaxed text-fg-muted">{path.body}</p>
              <Link to={path.href} className="mt-auto inline-block pt-6 text-accent">
                Explore services →
              </Link>
            </article>
          ))}
        </div>
      </Row>
      <Row
        id="contact"
        index="07"
        label="Next step"
        title="Discuss your project."
        lede={clientExperience.landingIntros.company.availability}
      >
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/contact">Discuss your project</Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link to="/services">Explore services</Link>
          </Button>
        </div>
      </Row>
    </>
  );
}

function Hero() {
  return (
    <section className="vision-hero vision-hero-bleed bp-grid-fade" aria-labelledby="hero-title">
      <div className="vision-hero-atmosphere" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-24">
        <p className="eyebrow vision-rise">Quesar by {site.company}</p>
        <p className="vision-rise mt-3 text-sm font-medium tracking-wide text-fg-muted">
          Private AI operations.
        </p>
        <h1 id="hero-title" className="vision-title vision-rise mt-6 max-w-[14ch]">
          {homeVision.hero.title}
          <br />
          <span>{homeVision.hero.emphasis}</span>
        </h1>
        <p className="vision-lede vision-rise mt-7 max-w-[48ch] text-lg leading-8">
          {homeVision.hero.lede}
        </p>
        <div className="vision-rise mt-10 flex flex-wrap items-center gap-3">
          <AbbeyBetaButton size="lg" />
          <Button asChild variant="secondary" size="lg">
            <Link to={clientExperience.hero.secondaryCta.href}>
              {clientExperience.hero.secondaryCta.label}
            </Link>
          </Button>
        </div>
        <p className="vision-rise mt-4 text-sm text-fg-muted">
          {abbeyBeta.name} for {abbeyBeta.platforms}. {abbeyBeta.release}
        </p>
      </div>
      <div className="relative mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-2 border-t border-border px-4 py-4 sm:px-6">
        <a href="#abbey-app" className="vision-section-link inline-flex min-h-11 items-center">
          See the app ↓
        </a>
        <a href="#ecosystem" className="vision-section-link inline-flex min-h-11 items-center">
          Explore the ecosystem ↓
        </a>
        <a href="#catalog" className="vision-section-link inline-flex min-h-11 items-center">
          Ask the catalog ↓
        </a>
        <a href="#film" className="vision-section-link inline-flex min-h-11 items-center">
          Watch the film ↓
        </a>
      </div>
    </section>
  );
}

function Row({
  id,
  index,
  label,
  title,
  lede,
  wide = false,
  children,
}: {
  id: string;
  index: string;
  label: string;
  title: string;
  lede?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 border-b border-border"
    >
      <div
        className={cn(
          "mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-24",
          wide ? "" : "lg:grid-cols-12 lg:gap-10",
        )}
      >
        <header className={cn(wide ? "max-w-3xl" : "lg:col-span-5")}>
          <p className="eyebrow">
            <span className="bp-index">{index}</span>
            {label}
          </p>
          <h2 id={`${id}-title`} className="section-title mt-4">
            {title}
          </h2>
          {lede ? (
            <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-fg-muted">{lede}</p>
          ) : null}
        </header>
        <div className={cn("min-w-0", wide ? "" : "lg:col-span-7")}>{children}</div>
      </div>
    </section>
  );
}
