import { docs } from "@/lib/mlai/categories/docs";
import { headingId } from "@/lib/utils";
import { SideNav, SideNavGroup } from "./side-nav";

/** Docs grouped for the sidebar, in the order they appear in `docs`. */
const docGroups = docs.reduce<{ group: string; items: typeof docs }[]>((groups, doc) => {
  const last = groups.at(-1);
  if (last?.group === doc.group) last.items.push(doc);
  else groups.push({ group: doc.group, items: [doc] });
  return groups;
}, []);

export function DocSidebar({ current }: { current?: string }) {
  return (
    <SideNav label="Docs">
      {docGroups.map((group) => (
        <SideNavGroup
          key={group.group}
          title={group.group}
          current={current}
          items={group.items.map((item) => ({
            id: item.slug,
            to: `/docs/${item.slug}`,
            label: item.navLabel,
          }))}
        />
      ))}
    </SideNav>
  );
}

export function DocOutline({ headings }: { headings: readonly string[] }) {
  if (!headings.length) return null;
  return (
    <nav
      aria-label="On this page"
      className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] flex-col gap-3 self-start overflow-y-auto xl:flex"
    >
      <p className="text-sm font-medium">On this page</p>
      <ul className="flex flex-col gap-2 border-l pl-4">
        {headings.map((heading) => (
          <li key={heading}>
            <a
              href={`#${headingId(heading)}`}
              className="block text-sm leading-snug text-muted-foreground transition-colors hover:text-foreground"
            >
              {heading}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
