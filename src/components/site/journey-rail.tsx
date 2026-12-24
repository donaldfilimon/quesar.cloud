import { Link } from "@/framework/router";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { container } from "./section";

const journeys = [
  { id: "home", to: "/", label: "Home" },
  { id: "architecture", to: "/architecture", label: "Architecture" },
  { id: "console", to: "/console", label: "Console" },
  { id: "investors", to: "/investors", label: "Investors" },
  { id: "developers", to: "/developers", label: "Developers" },
] as const;

export function JourneyRail({ current }: { current: (typeof journeys)[number]["id"] }) {
  return (
    <nav aria-label="Orientation journeys" className="border-y">
      <ScrollArea className={container}>
        <ul className="-mx-2.5 flex w-max gap-1 py-2">
          {journeys.map((item) => {
            const active = current === item.id;
            return (
              <li key={item.id}>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={cn(active ? "bg-muted" : "text-muted-foreground")}
                >
                  <Link to={item.to} aria-current={active ? "page" : undefined}>
                    {item.label}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </nav>
  );
}
