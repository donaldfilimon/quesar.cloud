import { nav } from "@/lib/site-identity";

export const linkClass =
  "inline-flex h-9 items-center rounded-lg px-3 text-sm no-underline transition-colors hover:bg-muted";

export const mobileTriggerClass =
  "inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted lg:hidden";

export function navActive(to: string, pathname: string) {
  if (to === "/research") {
    return (
      pathname === "/research" ||
      (pathname.startsWith("/research/") && !pathname.startsWith("/research/implementations"))
    );
  }
  if (
    to === "/docs" ||
    to === "/apps" ||
    to === "/products" ||
    to === "/research/implementations"
  ) {
    return pathname === to || pathname.startsWith(`${to}/`);
  }
  return pathname === to;
}

const moreDestinations = [
  { to: "/abbey-app", label: "Abbey AI app" },
  { to: "/quesar", label: "Quesar" },
  { to: "/company", label: "Company" },
  { to: "/products", label: "Products" },
  { to: "/showcase", label: "Showcase" },
  { to: "/architecture", label: "Architecture" },
  { to: "/research", label: "Research" },
  { to: "/research/implementations", label: "Implementations" },
  { to: "/docs", label: "Docs" },
  { to: "/apps", label: "Apps" },
  { to: "/dashboard", label: "Desk" },
  { to: "/console", label: "Console" },
  { to: "/studio", label: "Studio" },
  { to: "/workspace", label: "Workspace" },
  { to: "/investors", label: "Investors" },
  { to: "/developers", label: "Developers" },
] as const;

export const extra = moreDestinations.filter(
  (item) => !nav.some((primary) => primary.to === item.to),
);

/** Primary nav, then the "More" destinations, then contact: each path once. */
export const mobileLinks = [...nav, ...extra, { to: "/contact", label: "Contact" }].filter(
  (item, index, all) => all.findIndex((other) => other.to === item.to) === index,
);
