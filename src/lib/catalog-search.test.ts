import { describe, expect, it } from "vitest";
import { catalogHits, localDeskReply, overlap } from "./catalog-search";

describe("catalog-search", () => {
  it("scores lexical overlap", () => {
    expect(overlap("wdbx memory", "WDBX supplies memory substrate")).toBeGreaterThan(0);
    expect(overlap("zzz", "nothing matching")).toBe(0);
  });

  it("returns ranked architecture hits", () => {
    const hits = catalogHits("wdbx", 3);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(3);
    expect(hits[0]?.href).toContain("/architecture");
  });

  it("names the local desk limit when the model is off", () => {
    const text = localDeskReply("wdbx", []);
    expect(text).toContain("lexical overlap");
  });
});
