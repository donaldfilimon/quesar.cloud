import { createFileRoute, Link } from "@/framework/router";
import { Button } from "@/components/ui/button";
import { PageClose, PageHero, RouteFrame, Section } from "@/components/site";
import { ProfilePhoto } from "@/components/site/profile-photo";
import { team } from "@/lib/mlai/categories/team";
import { teamIntro } from "@/lib/mlai/pages";
import { extendDescription, pageHead } from "@/lib/seo";
import { collectionPageLd, jsonLdScript } from "@/lib/mlai/structured-data";

const title = "Team — MLAI";
const description = extendDescription(
  "MLAI team: founder and systems architect Donald Filimon.",
  team[0]?.bio.match(/Leads [^.]*\./)?.[0],
);

export const Route = createFileRoute("/team")({
  head: () => ({
    ...pageHead(title, description),
    scripts: [
      jsonLdScript(
        collectionPageLd(
          "/team",
          title,
          description,
          team.flatMap((person) =>
            person.slug ? [{ url: `/team/${person.slug}`, name: person.name }] : [],
          ),
        ),
      ),
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  return (
    <RouteFrame>
      <PageHero title={teamIntro.title} lede={teamIntro.lede} />
      <Section>
        <ul className="flex flex-col gap-16">
          {team.map((person) => (
            <li
              key={person.name}
              className="grid gap-x-12 gap-y-6 md:grid-cols-[18rem_minmax(0,1fr)] md:items-center"
            >
              <ProfilePhoto
                name={person.name}
                image={person.image}
                className="aspect-[4/5] w-full max-w-72"
              />
              <div className="flex flex-col items-start gap-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-3xl">{person.name}</h2>
                  <p className="text-lg text-muted-foreground">{person.role}</p>
                </div>
                <p className="max-w-[62ch] leading-7">{person.bio}</p>
                {person.slug ? (
                  <Button asChild variant="outline">
                    <Link
                      to="/team/$slug"
                      params={{ slug: person.slug }}
                      aria-label={`Read ${person.name}'s profile`}
                    >
                      Read profile
                    </Link>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={teamIntro.join.title} lede={teamIntro.join.body}>
        <Button asChild variant="outline">
          <a href={teamIntro.join.href}>{teamIntro.join.label}</a>
        </Button>
      </Section>
      <PageClose
        primary={{ to: "/company", label: "Company" }}
        next={[
          { to: "/about", label: "About", body: "Values and registration-level facts." },
          { to: "/developers", label: "Developers", body: "The public tree this team ships." },
        ]}
      />
    </RouteFrame>
  );
}
