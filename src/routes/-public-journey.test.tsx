import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
vi.mock("@/framework/router", () => ({
  createFileRoute: () => (options: { component: () => ReactNode }) => ({ options }),
  Link: ({
    to,
    params,
    children,
    ...props
  }: {
    to: string;
    params?: Record<string, string>;
    children: ReactNode;
  }) => (
    <a href={to.replace(/\$(\w+)/g, (match, key: string) => params?.[key] ?? match)} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/site/trailer", () => ({ Trailer: () => <div>Film preview</div> }));
import { abbeyBeta } from "@/lib/abbey-beta";
import { Route } from "./index";
describe("client homepage", () => {
  it("keeps a brand-first hero and a shorter evidence journey", () => {
    const Home = Route.options.component!;
    const html = renderToStaticMarkup(<Home />);
    expect(html).toContain("Human imagination.");
    expect(html).toContain("Adaptive intelligence.");
    expect(html).toContain("Private AI operations.");
    const beta = `<a href="${abbeyBeta.href}"`;
    expect(html.indexOf(beta)).toBeGreaterThan(-1);
    expect(html.indexOf(beta)).toBeLessThan(html.indexOf("Explore the platform"));
    expect(html).toContain("View Abbey AI Beta");
    expect(html).toContain(abbeyBeta.release);
    // The app is the only thing the home page offers for testing.
    const testLinks = html.match(/https:\/\/testflight[^"]*/g) ?? [];
    expect(new Set(testLinks)).toEqual(new Set([abbeyBeta.href]));
    expect(html).toContain("Discuss your project");
    for (const text of [
      "Assess the system",
      "Build a bounded workflow",
      "Harden the release path",
      "Inspect the architecture",
      "Film preview",
      "AI should amplify human creativity.",
      "Distinct roles. One inspectable architecture.",
      "Ask the architecture without inventing a model.",
      "Explore the catalog",
    ])
      expect(html).toContain(text);
    expect(html).toContain('href="/contact"');
    expect(html).toContain('href="/platform"');
    expect(html).toContain("Planned");
    expect(html).toContain('href="/abbey"');
    expect(html).toContain('href="/developers"');
    expect(html).toContain('href="/architecture"');
    expect(html).toContain('id="catalog"');
    expect(html).toContain('id="film"');
    expect(html).toContain('id="builders"');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
