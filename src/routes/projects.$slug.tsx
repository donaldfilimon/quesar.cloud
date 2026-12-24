import { createFileRoute, notFound } from "@/framework/router";
import { BulletList, Callout, LinkItem, PageClose, PageHero, Section } from "@/components/site";
import { projects } from "@/lib/mlai/categories/projects";
import { jsonLdScript, projectLd } from "@/lib/mlai/structured-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$slug")({
  // `projects` is only referenced from `loader` and `component`, which share one
  // lazy chunk; `head` reads loaderData so the dataset stays out of the main bundle.
  codeSplitGroupings: [["loader", "component"]],
  loader: ({ params }) => {
    const project = projects.find((item) => item.slug === params.slug);
    if (!project) throw notFound();
    return { name: project.name, description: project.description, ld: projectLd(project) };
  },
  head: ({ loaderData }) => ({
    ...pageHead(
      `${loaderData?.name ?? "Project"} — MLAI`,
      loaderData?.description ?? "MLAI project.",
    ),
    scripts: loaderData ? [jsonLdScript(loaderData.ld)] : [],
  }),
  component: ProjectPage,
});

function ProjectPage() {
  const { slug } = Route.useParams();
  const project = projects.find((item) => item.slug === slug);
  if (!project) throw notFound();
  return (
    <>
      <PageHero title={project.name} lede={project.tagline}>
        <p className="mt-4 font-medium">{project.kind}</p>
      </PageHero>
      <Section>
        <div className="flex max-w-3xl flex-col gap-10">
          <p className="text-lg">{project.description}</p>
          <div className="flex flex-col gap-4">
            <h2 className="text-xl">Scope</h2>
            <BulletList items={project.scope} columns="" />
          </div>
          <Callout label="Limit">{project.limit}</Callout>
          <LinkItem to={project.source.url} title={project.source.title} heading="h2" />
        </div>
      </Section>
      <PageClose
        primary={{ to: project.docsHref, label: "Docs" }}
        secondary={[{ to: "/projects", label: "Directory" }]}
        next={[
          {
            to: "/architecture",
            label: "Architecture",
            body: "Where this project sits on the stack.",
          },
        ]}
      />
    </>
  );
}
