import { FileTextIcon, LibraryIcon } from "lucide-react";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { Link } from "@/framework/router";
import type { CatalogHit } from "@/lib/catalog-search";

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
    <TraceCollapsible defaultOpen className={className}>
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <LibraryIcon />
          </TraceIcon>
          <TraceTitle>{title}</TraceTitle>
          <TraceDescription className="text-muted-foreground">{visible.length}</TraceDescription>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <Trace className="gap-4">
          {visible.map((hit) => (
            <div key={hit.id} className="flex flex-col gap-1">
              <Link to="/architecture" search={{ node: hit.id }} className="w-fit max-w-full">
                <TraceLine className="font-medium text-link">
                  <TraceIcon>
                    <FileTextIcon />
                  </TraceIcon>
                  <TraceTitle>{hit.title}</TraceTitle>
                </TraceLine>
              </Link>
              <p className="pl-6 text-sm text-muted-foreground">{hit.excerpt}</p>
            </div>
          ))}
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
