import { createFileRoute, useNavigate } from "@/framework/router";
import { PageHero, Section } from "@/components/site";
import { StudioTabs } from "@/components/studio/studio-tabs";
import { isStudioTab, type StudioTab } from "@/components/studio/tabs";
import { RequireSession } from "@/lib/auth/gates";

export const Route = createFileRoute("/studio")({
  validateSearch: (search: Record<string, unknown>): { tab?: StudioTab } => ({
    tab: isStudioTab(search.tab) && search.tab !== "agents" ? search.tab : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Studio — Quesar" },
      {
        name: "description",
        content:
          "Your own agents, generated interfaces, artifacts, projects and experiments, sealed at rest.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StudioPage,
});

function StudioPage() {
  const { tab = "agents" } = Route.useSearch();
  const navigate = useNavigate({ from: "/studio" });
  return (
    <RequireSession feature="The studio">
      {() => (
        <>
          <PageHero
            eyebrow="Studio"
            title="Build your own."
            lede="Agents, interfaces, artifacts, projects and experiments, private to your account. Each save is a sealed version you can undo."
          />
          <Section>
            <StudioTabs
              tab={tab}
              onTab={(next) =>
                void navigate({ search: () => ({ tab: next === "agents" ? undefined : next }) })
              }
            />
          </Section>
        </>
      )}
    </RequireSession>
  );
}
