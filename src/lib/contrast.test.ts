import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio, readThemeTokens } from "./color-contrast";

// Guards the "AA for every text pair" promise in src/styles.css.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const css = read("../styles.css");

const themes = {
  light: readThemeTokens(css, `:root, [data-theme="light"]`),
  dark: readThemeTokens(css, `[data-theme="dark"]`),
};

const textTokens = ["--foreground", "--muted-foreground", "--link", "--success", "--warning"];
const surfaces = ["--background", "--card", "--muted"];
const textPairs = textTokens.flatMap((fg) => surfaces.map((bg) => [fg, bg] as const));

describe.each(Object.entries(themes))("%s theme contrast (WCAG AA)", (_name, tokens) => {
  it.each(textPairs)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["--background", "--card"])("--ring on %s is at least 3:1", (bg) => {
    expect(contrastRatio(tokens["--ring"], tokens[bg])).toBeGreaterThanOrEqual(3);
  });

  // Field outlines are the only boundary a text input has (WCAG 1.4.11).
  it.each(["--background", "--card"])("--input on %s is at least 3:1", (bg) => {
    expect(contrastRatio(tokens["--input"], tokens[bg])).toBeGreaterThanOrEqual(3);
  });
});

// The cinematic rooms keep the film palette their exports were captured with.
describe("film palette contrast (WCAG AA)", () => {
  const tokens = readThemeTokens(read("../cinematic/theme.css"), ".mlai-ds.mlai-ds");
  const pairs = ["--fg", "--fg-muted", "--fg-subtle"].flatMap((fg) =>
    ["--bg", "--card", "--muted"].map((bg) => [fg, bg] as const),
  );
  it.each(pairs)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
