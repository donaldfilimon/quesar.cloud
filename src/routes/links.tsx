import { createFileRoute } from "@/framework/router";
import { AppLink } from "@/components/site/app-link";
import { LinkItem, PageClose, PageHero, Section } from "@/components/site";
import { searchIndex } from "@/lib/search-pages";
import { appSurfaces } from "@/lib/catalog";
import { internalHref, isExternal } from "@/lib/internal";
import { linkHub } from "@/lib/mlai/pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/links")({
  head: () =>
    pageHead(
      "Links — Quesar directory",
      "Link hub and internal directory of Quesar pages and apps.",
    ),
  component: LinksPage,
});

function LinksPage() {
  const groups = new Map<string, { title: string; href: string }[]>();
  for (const item of searchIndex) {
    const list = groups.get(item.group) ?? [];
    list.push({ title: item.title, href: item.href });
    groups.set(item.group, list);
  }
  const apps = groups.get("Apps") ?? [];
  groups.set("Apps", [
    ...apps,
    ...appSurfaces
      .filter((app) => !apps.some((item) => item.href === app.path))
      .map((app) => ({ title: app.name, href: app.path })),
  ]);
  return (
    <>
      <PageHero
        title="Every important door, one screen."
        lede="Source, reference docs, the founder's profile, and the product surfaces. GitHub repositories open on this site's source pages; the few links that leave the site say so."
      />
      <Section>
        <div className="flex flex-col gap-16">
          {linkHub.map((section) => (
            <div key={section.title} className="flex flex-col gap-6">
              <h2 className="text-2xl">{section.title}</h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {section.items.map((item) => {
                  const href = internalHref(item.href);
                  return (
                    <li key={item.title} className="flex">
                      <LinkItem to={item.href} title={item.title} body={item.body}>
                        <span className="break-words">
                          {isExternal(href)
                            ? `External · ${href.replace(/^https?:\/\//, "")}`
                            : `On this site · ${href}`}
                        </span>
                      </LinkItem>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <Section title="The map of this site.">
        <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {[...groups].map(([group, items]) => (
            <div key={group} className="flex flex-col gap-3">
              <h3 className="text-base">{group}</h3>
              <ul className="flex flex-col gap-2">
                {items.map((item) => (
                  <li key={item.href}>
                    <AppLink
                      to={item.href}
                      className="text-muted-foreground no-underline hover:text-foreground hover:underline"
                    >
                      {item.title}
                    </AppLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <PageClose
        primary={{ to: "/", label: "Home" }}
        next={[{ to: "/apps", label: "Apps", body: "Working orientations of the same names." }]}
      />
    </>
  );
}
