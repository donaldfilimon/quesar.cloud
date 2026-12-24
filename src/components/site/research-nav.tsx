import { research } from "@/lib/mlai/categories/research";
import { researchContext } from "@/lib/mlai/categories/research-context";
import { SideNav, SideNavGroup } from "./side-nav";

export function ResearchSidebar({ current }: { current?: string }) {
  return (
    <SideNav label="Research">
      <SideNavGroup title="All research" to="/research" />
      {research.tracks.map((track) => (
        <SideNavGroup
          key={track.id}
          title={track.name}
          to={`/research/${track.overviewSlug}`}
          isCurrent={current === track.overviewSlug}
          current={current}
          items={research.publications
            .filter((paper) => paper.topic === track.id && paper.slug !== track.overviewSlug)
            .map((paper) => ({
              id: paper.slug,
              to: `/research/${paper.slug}`,
              label: paper.title,
            }))}
        />
      ))}
      <SideNavGroup
        title="Implementations"
        to="/research/implementations"
        current={current}
        items={researchContext.map((item) => ({
          id: item.slug,
          to: `/research/implementations/${item.slug}`,
          label: item.title,
        }))}
      />
    </SideNav>
  );
}
