import { abbeyBeta } from "@/lib/abbey-beta";

/** What the app window links to. The beta's own facts are in `abbey-beta.ts`. */
export const site = {
  name: abbeyBeta.name,
  privacyUrl: "/abbey-app/privacy",
  supportUrl: "/abbey-app/support",
} as const;

export const release = {
  href: abbeyBeta.href,
  short: "Get the beta",
  long: abbeyBeta.label,
  how: abbeyBeta.release,
  title: "Get the beta",
} as const;
