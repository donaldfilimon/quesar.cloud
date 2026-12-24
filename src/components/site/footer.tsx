import { Link } from "@/framework/router";
import { ProvLegend } from "./prov-tag";
import { Logo } from "./logo";
import { site } from "@/lib/site-identity";

const groups = [
  {
    title: "Product",
    links: [
      { to: "/abbey-app", label: "Abbey AI app" },
      { to: "/quesar", label: "Quesar" },
      { to: "/platform", label: "Platform" },
      { to: "/abbey", label: "Abbey" },
      { to: "/abi", label: "ABI" },
      { to: "/wdbx", label: "WDBX" },
    ],
  },
  {
    title: "Developers",
    links: [
      { to: "/architecture", label: "Architecture" },
      { to: "/developers", label: "Source" },
      { to: "/console", label: "Console" },
      { to: "/quasar/sites", label: "Quasar sites" },
      { to: "/research", label: "Research" },
      { to: "/research/implementations", label: "Implementations" },
      { to: "/docs", label: "Docs" },
      { to: "/workspace", label: "Workspace" },
      { to: "/apps", label: "Apps" },
    ],
  },
  {
    title: "MLAI",
    links: [
      { to: "/company", label: "Company" },
      { to: "/blog", label: "Blog" },
      { to: "/projects", label: "Projects" },
      { to: "/services", label: "Services" },
      { to: "/investors", label: "Investors" },
      { to: "/privacy", label: "Privacy" },
      { to: "/security", label: "Security" },
      { to: "/terms", label: "Terms" },
      { to: "/contact", label: "Contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t [body:has([data-slot=sidebar-wrapper])_&]:hidden">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.4fr_2fr]">
        <div>
          <Logo />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
            MLAI builds assistant workflows, memory systems, and developer tools with inspectable
            sources and explicit implementation boundaries.
          </p>
          <ul className="mt-4 flex flex-col gap-2 text-sm">
            <li>
              <a href={`mailto:${site.contact.email}`} className="break-words text-link">
                {site.contact.email}
              </a>
            </li>
            <li>
              <a href={`tel:${site.contact.phoneInternational}`} className="text-link">
                {site.contact.phone}
              </a>
            </li>
          </ul>
          <ProvLegend className="mt-6 max-w-sm" />
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {groups.map((group) => (
            <div key={group.title}>
              <p className="text-sm font-medium">{group.title}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.to}
                      className="text-sm text-muted-foreground no-underline hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-2 border-t px-4 py-6 text-sm text-muted-foreground sm:px-6">
        <p>© {new Date().getFullYear()} MLAI. ABI and WDBX include Apache-2.0 licenses.</p>
        <p className="max-w-3xl">
          The static preview provides orientation and browser demos. A configured server separately
          supports protected field notes and consent-gated model requests.
        </p>
      </div>
    </footer>
  );
}
