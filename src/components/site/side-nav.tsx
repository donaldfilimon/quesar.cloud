import type { ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Link } from "@/framework/router";
import { cn } from "@/lib/utils";

/**
 * Section navigation beside an article. Wide screens keep it in view; on small ones it folds
 * behind a button so the article comes first.
 */
export function SideNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Collapsible asChild>
      <nav
        aria-label={label}
        className="min-w-0 self-start lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-2"
      >
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="group/side-nav w-full justify-between lg:hidden">
            Browse {label.toLowerCase()}
            <ChevronDownIcon
              data-icon="inline-end"
              className="group-aria-expanded/side-nav:rotate-180"
            />
          </Button>
        </CollapsibleTrigger>
        {/* Always in the page, so wide screens and crawlers have the links. */}
        <CollapsibleContent
          forceMount
          className="flex flex-col gap-6 pt-4 data-[state=closed]:hidden lg:pt-0 lg:data-[state=closed]:flex"
        >
          {children}
        </CollapsibleContent>
      </nav>
    </Collapsible>
  );
}

export function SideNavGroup({
  title,
  to,
  items = [],
  current,
  isCurrent = false,
}: {
  title: string;
  /** Where the group's title leads, if it has a page. */
  to?: string;
  items?: readonly { to: string; label: string; id: string }[];
  current?: string;
  /** The page is the one the title leads to. */
  isCurrent?: boolean;
}) {
  const row = (active: boolean) =>
    cn(
      "flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-sm leading-snug transition-colors",
      active
        ? "bg-muted font-medium text-foreground"
        : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );
  return (
    <div className="flex flex-col gap-1">
      {to ? (
        <Link
          to={to}
          aria-current={isCurrent ? "page" : undefined}
          className={cn(row(isCurrent), "font-medium text-foreground")}
        >
          {title}
        </Link>
      ) : (
        <p className="px-2.5 text-sm font-medium">{title}</p>
      )}
      {items.length ? (
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={item.to}
                aria-current={item.id === current ? "page" : undefined}
                className={row(item.id === current)}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
