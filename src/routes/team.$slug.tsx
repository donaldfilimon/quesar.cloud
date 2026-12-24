import { createFileRoute, Link, notFound } from "@/framework/router";
import { Globe, MapPin } from "lucide-react";
import { MathArticleBody } from "@/components/site/math-article";
import { CopyGrid, PageClose, PageHero, Section } from "@/components/site";
import { ProfilePhoto } from "@/components/site/profile-photo";
import { Button } from "@/components/ui/button";
import { team } from "@/lib/mlai/categories/team";
import { jsonLdScript, personLd } from "@/lib/mlai/structured-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/team/$slug")({
  // `team` is only referenced from `loader` and `component`, which share one lazy
  // chunk; `head` reads loaderData so the dataset stays out of the main bundle.
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const person = team.find((item) => item.slug === params.slug);
    if (!person) throw notFound();
    return { name: person.name, description: person.tagline ?? person.bio, ld: personLd(person) };
  },
  head: ({ loaderData }) => ({
    ...pageHead(`${loaderData?.name ?? "Team"} — MLAI`, loaderData?.description ?? "MLAI team."),
    scripts: loaderData ? [jsonLdScript(loaderData.ld)] : [],
  }),
  component: TeamProfile,
});

function TeamProfile() {
  const { slug } = Route.useParams();
  const person = team.find((item) => item.slug === slug);
  if (!person) throw notFound();
  const socials = person.socials ?? {};
  const web = socials.web
    ? socials.web.startsWith("http")
      ? socials.web
      : `https://${socials.web}`
    : null;
  return (
    <>
      <PageHero title={person.name} lede={person.tagline ?? person.bio}>
        <p className="mt-4 text-lg font-medium">{person.role}</p>
      </PageHero>
      <Section>
        <div className="grid gap-10 md:grid-cols-[18rem_minmax(0,1fr)] md:items-start">
          <div className="flex flex-col gap-5 md:sticky md:top-20">
            <ProfilePhoto
              name={person.name}
              image={person.image}
              className="aspect-square w-full"
            />
            {socials.github || socials.x || web ? (
              <ul className="flex flex-wrap gap-2">
                {socials.github ? (
                  <li>
                    <Button asChild variant="outline">
                      <a
                        href={`https://github.com/${socials.github}`}
                        rel="noopener noreferrer"
                        target="_blank"
                        aria-label={`${person.name} on GitHub`}
                      >
                        GitHub · {socials.github}
                      </a>
                    </Button>
                  </li>
                ) : null}
                {socials.x ? (
                  <li>
                    <Button asChild variant="outline">
                      <a
                        href={`https://x.com/${socials.x}`}
                        rel="noopener noreferrer"
                        target="_blank"
                        aria-label={`${person.name} on X`}
                      >
                        X · @{socials.x}
                      </a>
                    </Button>
                  </li>
                ) : null}
                {web ? (
                  <li>
                    <Button asChild variant="outline">
                      <a
                        href={web}
                        rel="noopener noreferrer"
                        target="_blank"
                        aria-label={`${person.name} website`}
                      >
                        <Globe data-icon="inline-start" aria-hidden="true" /> {socials.web}
                      </a>
                    </Button>
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>
          <div>
            {person.location ? (
              <p className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="size-4" aria-hidden="true" /> {person.location}
              </p>
            ) : null}
            <p className="mt-4 max-w-[66ch] text-lg leading-8">{person.bio}</p>
            {person.focusAreas?.length ? (
              <div className="mt-12">
                <h2 className="text-2xl">Focus areas</h2>
                <div className="mt-5">
                  <CopyGrid
                    items={person.focusAreas.map((area) => ({
                      title: area.title,
                      body: area.description,
                    }))}
                  />
                </div>
              </div>
            ) : null}
            {person.projects?.length ? (
              <div className="mt-12">
                <h2 className="text-2xl">Signature work</h2>
                <div className="mt-5">
                  <CopyGrid
                    items={person.projects.map((project) => ({
                      title: project.name,
                      body: project.description,
                      note: project.lang,
                      href: project.url ?? "/source",
                    }))}
                  />
                </div>
              </div>
            ) : null}
            {person.body?.length ? (
              <div className="mt-12">
                <MathArticleBody sections={person.body} />
              </div>
            ) : null}
            <div className="mt-14 flex flex-col items-start gap-4 border-t pt-8">
              <h2 className="text-xl">Building something aligned?</h2>
              <Button asChild>
                <Link to="/contact">Start an inquiry</Link>
              </Button>
            </div>
          </div>
        </div>
      </Section>
      <PageClose
        primary={{ to: "/team", label: "All of the team" }}
        next={[
          { to: "/company", label: "Company", body: "Registration-level facts." },
          { to: "/source", label: "Source", body: "The public tree." },
        ]}
      />
    </>
  );
}
