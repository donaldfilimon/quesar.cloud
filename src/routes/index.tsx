import { createFileRoute, Link } from "@/framework/router";
import { AbbeyBetaButton, AppShot } from "@/components/site/abbey-beta";
import { CodeBlock } from "@/components/site/code";
import { container, Section } from "@/components/site/section";
import { StatusBadge } from "@/components/site/status-badge";
import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { CatalogExplorer } from "@/components/site/catalog-explorer";
import { Trailer } from "@/components/site/trailer";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { abbeyBeta, abbeyShots } from "@/lib/abbey-beta";
import { site } from "@/lib/site-identity";
import { pageHead } from "@/lib/seo";
import { homeVision } from "@/lib/home-vision";

const HOME_TITLE = `Quesar by ${site.company}: Private AI operations`;
const HOME_DESCRIPTION =
  "AI engineering engagements for traceable retrieval, bounded agent workflows, and private deployment.";

export const Route = createFileRoute("/")({
  head: () => pageHead(HOME_TITLE, HOME_DESCRIPTION),
  component: Home,
});

const personaTone = {
  abbey: "text-persona-abbey",
  aviva: "text-persona-aviva",
  abi: "text-persona-abi",
  wdbx: "text-foreground",
} as const;

function Home() {
  return (
    <>
      <Hero />
      <section
        id="abbey-app"
        aria-labelledby="abbey-app-title"
        className={`${container} scroll-mt-20 pt-16 pb-14 sm:pt-20 sm:pb-20`}
      >
        <div className="grid gap-10 lg:grid-cols-[5fr_6fr] lg:gap-16">
          <div className="flex flex-col items-start gap-5">
            <h2 id="abbey-app-title" className="text-3xl sm:text-4xl">
              {abbeyBeta.home.title}
            </h2>
            <p className="text-lg text-muted-foreground">{abbeyBeta.home.lede}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="outline">
                <Link to="/abbey-app">See what it does</Link>
              </Button>
            </div>
          </div>
          <ul className="flex flex-col divide-y self-start border-y text-lg">
            {abbeyBeta.home.points.map((point) => (
              <li key={point} className="py-5">
                {point}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="belief-title" className="bg-muted">
        <div className={`${container} py-20 sm:py-28`}>
          <h2 id="belief-title" className="max-w-[18ch] text-4xl sm:text-5xl">
            {homeVision.belief.title}
          </h2>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground sm:text-xl">
            {homeVision.belief.body}
          </p>
        </div>
      </section>

      <Section
        id="ecosystem"
        title="Distinct roles. One inspectable architecture."
        lede="Abbey, Aviva, and Abi are persona roles in ABI. WDBX supplies the memory substrate. Read each implementation boundary before integrating."
      >
        <ul className="divide-y border-y">
          {homeVision.ecosystem.map((product) => (
            <li
              key={product.name}
              className="grid gap-x-10 gap-y-4 py-8 md:grid-cols-[14rem_1fr_auto]"
            >
              <div className="flex flex-col items-start gap-2">
                <h3 className={`text-2xl ${personaTone[product.tone]}`}>{product.name}</h3>
                <p className="font-medium">{product.role}</p>
                <StatusBadge status={product.status} />
              </div>
              <div className="flex max-w-xl flex-col gap-2">
                <p>{product.body}</p>
                <p className="text-sm text-muted-foreground">{product.boundary}</p>
              </div>
              <Button asChild variant="outline" className="justify-self-start">
                <Link to={product.href}>Explore {product.name}</Link>
              </Button>
            </li>
          ))}
        </ul>
        <Button asChild variant="link" className="mt-6 px-0">
          <Link to="/architecture">Inspect the architecture</Link>
        </Button>
      </Section>

      <Section
        id="catalog"
        title="Ask the architecture without inventing a model."
        lede="Lexical search over the on-site nodes, with local persona scoring. Live streaming desks stay on the signed-in server deployment."
      >
        <CatalogExplorer />
      </Section>

      <Section
        id="film"
        title="See the direction. Inspect the evidence."
        lede={clientExperience.landingIntros.showcase.availability}
      >
        <Trailer />
        <Button asChild variant="link" className="mt-4 px-0">
          <Link to="/showcase">Watch the trailer editions</Link>
        </Button>
      </Section>

      <Section id="builders" title={homeVision.developer.title} lede={homeVision.developer.body}>
        <CodeBlock
          code={homeVision.developer.code}
          label="Local CLI example. Requires ABI source setup"
        />
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/developers">Read the developer path</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/research">Visit the research library</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/source">Explore repositories</Link>
          </Button>
        </div>
      </Section>

      <Section
        id="engagements"
        title="Choose the next engineering decision."
        lede="Define a private AI engagement around retrieval, tool permissions, deployment topology, and evaluation."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {clientExperience.engagementPaths.map((path) => (
            <Card key={path.id}>
              <CardHeader>
                <CardTitle>
                  <h3 className="text-xl">{path.title}</h3>
                </CardTitle>
                <CardDescription>
                  <StatusBadge status={path.status} />
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 text-muted-foreground">{path.body}</CardContent>
              <CardFooter>
                <Button asChild variant="outline">
                  <Link to={path.href}>Explore services</Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        id="contact"
        title="Discuss your project."
        lede={clientExperience.landingIntros.company.availability}
      >
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/contact">Discuss your project</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link to="/services">Explore services</Link>
          </Button>
        </div>
      </Section>
    </>
  );
}

/** The product's own screens carry the page: a Mac window with an iPhone in front of it. */
function Hero() {
  return (
    <section aria-labelledby="hero-title" className="overflow-clip border-b">
      <div className={`${container} pt-16 sm:pt-24`}>
        <h1 id="hero-title" className="text-display">
          {homeVision.hero.title}
          <br />
          {homeVision.hero.emphasis}
        </h1>
        <p className="mt-6 max-w-[56ch] text-lg text-muted-foreground sm:text-xl">
          <span className="font-medium text-foreground">{clientExperience.hero.tagline}</span>{" "}
          {homeVision.hero.lede}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <AbbeyBetaButton size="lg" />
          <Button asChild variant="outline" size="lg">
            <Link to={clientExperience.hero.secondaryCta.href}>
              {clientExperience.hero.secondaryCta.label}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <a href="#ecosystem">Explore the ecosystem</a>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          {abbeyBeta.name} for {abbeyBeta.platforms}. {abbeyBeta.release}
        </p>
        <figure className="relative mt-14 sm:mt-20">
          <AppShot
            shot={abbeyShots.macToday}
            eager
            className="h-auto w-full rounded-t-2xl sm:w-[88%]"
          />
          <AppShot
            shot={abbeyShots.iphoneToday}
            className="absolute right-0 bottom-0 hidden h-auto w-[21%] translate-y-[12%] rounded-[2rem] ring-4 ring-background sm:block"
          />
          <figcaption className="sr-only">Screenshots show the app in development.</figcaption>
        </figure>
      </div>
    </section>
  );
}
