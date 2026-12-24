/**
 * `bun run og:images`: renders the per-section Open Graph cards into
 * public/og/<slug>.jpg (1200x630) from one template. Run it by hand when a
 * section's title or line changes and commit the output; the build does not
 * run it, so builds stay hermetic and need no browser.
 *
 * Uses the Playwright Chromium the e2e suite already installs, and the site's
 * own self-hosted font and palette: ink on white.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { OG_SECTIONS } from "../src/lib/og-sections.ts";

const font = (path: string) =>
  `data:font/woff2;base64,${readFileSync(resolve("node_modules", path)).toString("base64")}`;
const sans = font("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2");

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function card(section: (typeof OG_SECTIONS)[number]): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:G;src:url(${sans}) format("woff2");font-weight:100 900}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fff;color:#0a0a0a;font-family:G}
.wrap{position:absolute;inset:72px 80px;display:flex;flex-direction:column}
.top{display:flex;align-items:center;justify-content:space-between;font-size:28px;color:#5f5f5f}
.brand{display:flex;align-items:center;gap:18px;color:#0a0a0a;font-weight:600}
.mark{display:flex;align-items:center;justify-content:center;width:60px;height:60px;border-radius:14px;background:#0a0a0a}
h1{font-weight:600;font-size:${section.title.length > 10 ? 108 : 136}px;line-height:1;letter-spacing:-.045em;margin-top:auto}
p{font-size:36px;line-height:1.35;color:#5f5f5f;margin-top:28px;max-width:28em;text-wrap:balance}
</style></head><body><div class="wrap">
<div class="top"><span class="brand"><span class="mark"><svg width="36" height="25" viewBox="0 0 44 30" fill="none"><polyline points="3,27 11,4 22,19 33,4 41,27" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><g fill="#fff">${[
    [3, 27],
    [11, 4],
    [22, 19],
    [33, 4],
    [41, 27],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6"/>`)
    .join(
      "",
    )}</g></svg></span>Quesar by MLAI</span><span>quesar.cloud${escape(section.path)}</span></div>
<h1>${escape(section.title)}</h1><p>${escape(section.line)}</p>
</div></body></html>`;
}

mkdirSync("public/og", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const section of OG_SECTIONS) {
  await page.setContent(card(section), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/og/${section.slug}.jpg`, type: "jpeg", quality: 86 });
  console.log(`[og-images] public/og/${section.slug}.jpg`);
}
await browser.close();
