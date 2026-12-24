import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { parseContent, type InterfaceDocument } from "@/lib/studio/schemas";
import { InterfaceView } from "./interface-view";
import { STARTER } from "./interface-starter";

vi.mock("@/framework/router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

const document: InterfaceDocument = {
  schemaVersion: 1,
  title: "<script>alert(1)</script>",
  root: [
    { type: "text", text: "<img src=x onerror=alert(1)>" },
    { type: "metric", source: "notes.count" },
    { type: "feed", source: "notes.recent", limit: 1 },
    { type: "action", action: "open.docs" },
  ],
};

it("renders generated text inertly and marks unsaved data as pending", () => {
  const html = renderToStaticMarkup(<InterfaceView document={document} data={null} />);
  expect(html).not.toMatch(/<script|<img/);
  expect(html.match(/Shown after you save/g)).toHaveLength(2);
  expect(html).toContain('href="/docs"');
  expect(html).toContain("Read the docs");
});

it("shows a missing source as unavailable, never as a number", () => {
  const data = { metrics: {}, feeds: { "notes.recent": [] } };
  const html = renderToStaticMarkup(<InterfaceView document={document} data={data} />);
  expect(html).toContain("Unavailable");
  expect(html).toContain("Nothing yet.");
});

it("starts from a valid document", () => {
  expect(parseContent("interface", STARTER)).toEqual({ ok: true, content: STARTER });
});
