import { Link } from "@/framework/router";
import type { ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { TRIGGER_ATTR } from "./header-menus-loader";
import { extra, mobileLinks, mobileTriggerClass, navActive } from "./header-nav";
import { ThemeToggle } from "./theme-toggle";

// Loaded after hydration by header-menus-loader.ts; header.tsx, search.tsx and
// theme-toggle.tsx render plain triggers with the same markup until then.

export { Hint } from "./hint";
export { SearchDialog } from "./search-dialog";

/** The desktop "More of the site" dropdown. */
export function MoreMenu({
  open,
  onOpenChange,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className: string;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger className={className} {...{ [TRIGGER_ATTR]: "more" }}>
        More
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>More of the site</DropdownMenuLabel>
        {extra.map((item) => (
          <DropdownMenuItem key={item.to} asChild>
            <Link to={item.to} className="w-full no-underline">
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/contact" className="w-full no-underline">
            Contact
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The mobile navigation sheet; `children` is the trigger's content. */
export function MobileSheet({
  open,
  onOpenChange,
  pathname,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pathname: string;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger className={mobileTriggerClass} {...{ [TRIGGER_ATTR]: "menu" }}>
        {children}
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        className="gap-0 outline-none lg:hidden"
        // Radix skips links and would focus the theme button at the foot, whose
        // tooltip then takes the first Escape. Start on the sheet itself.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <SheetHeader className="h-16 justify-center border-b">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3"
          aria-label="Mobile"
        >
          <ul className="flex flex-col">
            {mobileLinks.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={() => onOpenChange(false)}
                  aria-current={navActive(item.to, pathname) ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-md px-3 text-base no-underline",
                    navActive(item.to, pathname)
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center justify-between border-t border-border px-4 py-2 sm:hidden">
          <span className="text-sm text-muted-foreground">Theme</span>
          <ThemeToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}
