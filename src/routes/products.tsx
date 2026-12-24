import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { clientExperience } from "@/lib/mlai/categories/client-experience";
import { createFileRoute, Link } from "@/framework/router";
import { HeroAvailability, PageClose, PageHero, RouteFrame, Section } from "@/components/site";
import { AppLink } from "@/components/site/app-link";
import { productJourneys } from "@/lib/mlai/categories/product-journeys";
import { products as productPages } from "@/lib/mlai/categories/products";
import { pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const title = "Products — Abbey AI, DarkMind, ABI, WDBX";
const description =
  "Abbey AI, DarkMind, ABI, Abbey, WDBX, and Quasar, each with its availability and limits named.";

export const Route = createFileRoute("/products")({
  head: () => ({
    ...pageHead(title, description),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/products",
          title,
          description,
          productPages.map((product) => ({
            url: `/products/${product.slug}`,
            name: product.name,
          })),
        ),
      ),
    ],
  }),
  component: ProductsPage,
});

function ProductsPage() {
  return (
    <RouteFrame>
      <PageHero
        title={clientExperience.landingIntros.products.title}
        lede={clientExperience.landingIntros.products.lede}
      >
        <HeroAvailability source={clientExperience.landingIntros.products.sources[0]}>
          {clientExperience.landingIntros.products.availability}
        </HeroAvailability>
      </PageHero>
      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          {productPages.map((product) => {
            const journey = productJourneys.find((item) => item.slug === product.slug);
            return (
              <Card key={product.slug} className="text-base [--card-spacing:--spacing(6)]">
                <CardHeader>
                  <CardTitle>
                    <h2 className="text-2xl">{product.name}</h2>
                  </CardTitle>
                  <CardDescription className="text-base">{product.kicker}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                  <p>{journey?.purpose ?? product.intro}</p>
                  {journey ? (
                    <div className="flex flex-col gap-1 text-sm">
                      {journey.availability === product.kicker ? null : (
                        <p className="font-medium">{journey.availability}</p>
                      )}
                      <p className="text-muted-foreground">{journey.limitation}</p>
                    </div>
                  ) : null}
                </CardContent>
                <CardFooter className="flex-wrap gap-2">
                  <Button asChild>
                    <Link to="/products/$slug" params={{ slug: product.slug }}>
                      Explore {product.name}
                    </Link>
                  </Button>
                  {journey ? (
                    <Button asChild variant="outline">
                      <AppLink to={journey.setupHref}>{journey.setupLabel}</AppLink>
                    </Button>
                  ) : null}
                </CardFooter>
              </Card>
            );
          })}
        </div>
        <p className="mt-10 text-muted-foreground">
          Choose by what you want to do:{" "}
          <Link to="/get-started" className="text-link underline underline-offset-4">
            Get started
          </Link>
          . Inspect the supporting{" "}
          <Link to="/research" className="text-link underline underline-offset-4">
            research collection
          </Link>
          .
        </p>
      </Section>
      <PageClose
        primary={{ to: "/contact", label: "Discuss your project" }}
        secondary={[
          { to: "/architecture", label: "Architecture" },
          { to: "/docs", label: "Documentation" },
        ]}
        next={[
          {
            to: "/quesar",
            label: "Quesar",
            body: "Inspect the product overview and its implementation boundaries.",
          },
          {
            to: "/apps",
            label: "Apps",
            body: "Preview app surfaces and inspect their setup requirements.",
          },
        ]}
      />
    </RouteFrame>
  );
}
