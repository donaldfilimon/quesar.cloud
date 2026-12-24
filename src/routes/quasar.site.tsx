import { createFileRoute, Link } from "@/framework/router";
import { QuasarFrame } from "@/components/quasar/shared";
import { QuasarSiteDetail } from "@/components/quasar/site-detail";
import { pageHead } from "@/lib/seo";

/** One site by `?id=`: ids exist only in the visitor's own Quasar service, so no page can be prerendered per site. */
export const Route = createFileRoute("/quasar/site")({
  // An all-digit id parses as a number.
  validateSearch: (search: Record<string, unknown>): { id?: string } => ({
    id: search.id === undefined || search.id === "" ? undefined : String(search.id),
  }),
  // The Quasar service is reached from the browser, never from this server.
  ssr: false,
  head: () => {
    const head = pageHead(
      "Site — Quasar",
      "Follow a Quasar generation, send edits and preview the site on your machine.",
    );
    return { meta: [...head.meta, { name: "robots", content: "noindex" }] };
  },
  component: QuasarSitePage,
});

function QuasarSitePage() {
  const { id } = Route.useSearch();
  if (!id)
    return (
      <QuasarFrame
        eyebrow="Quasar · site"
        title="No site chosen"
        lede="This page shows one site from your Quasar service. Pick it from the list."
      >
        <Link to="/quasar/sites" className="text-accent">
          Back to sites
        </Link>
      </QuasarFrame>
    );
  // Keyed so switching sites never carries one site's feed cursor into another.
  return <QuasarSiteDetail key={id} id={id} />;
}
