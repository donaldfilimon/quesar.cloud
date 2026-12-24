import { Link } from "@/framework/router";
import type { CatalogHit } from "@/lib/catalog-search";
import { cn } from "@/lib/utils";

export function Sources({
  hits,
  className,
  title = "Catalog sources",
}: {
  hits: CatalogHit[];
  className?: string;
  title?: string;
}) {
  const visible = hits.filter((hit) => hit.score > 0);
  if (!visible.length) return null;
  return (
    <div className={cn("grid gap-2 border-t border-border pt-3", className)}>
      <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </p>
      <ul className="grid gap-2">
        {visible.map((hit) => (
          <li key={hit.id} className="text-sm">
            <Link
              to="/architecture"
              search={{ node: hit.id }}
              className="font-medium text-link hover:underline"
            >
              {hit.title}
            </Link>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hit.excerpt}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
