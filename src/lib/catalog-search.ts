/**
 * Lexical overlap search over the on-site architecture catalog.
 * Safe for client and server: no LLM, no server-only imports.
 */
import { architectureNodes } from "@/lib/mlai/categories/architecture";

export type CatalogHit = {
  id: string;
  title: string;
  href: string;
  excerpt: string;
  score: number;
};

function tokens(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
}

export function overlap(query: string, text: string) {
  const wanted = new Set(tokens(query));
  if (!wanted.size) return 0;
  const seen = new Set(tokens(text));
  let hits = 0;
  for (const word of wanted) if (seen.has(word)) hits += 1;
  return hits / wanted.size;
}

export function catalogHits(query: string, limit = 4): CatalogHit[] {
  return architectureNodes
    .map((node) => {
      const excerpt = `${node.summary} ${node.detail}`.slice(0, 280);
      return {
        id: node.id,
        title: node.name,
        href: `/architecture?node=${node.id}`,
        excerpt,
        score: overlap(
          query,
          `${node.name} ${node.summary} ${node.detail} ${node.implemented.join(" ")}`,
        ),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function localDeskReply(
  desk: "abbey" | "aviva" | "abi" | "quesar" | "wdbx",
  hits: CatalogHit[],
) {
  const lines = hits
    .filter((hit) => hit.score > 0)
    .map((hit) => `${hit.title}: ${hit.excerpt}`)
    .slice(0, 2);
  const body = lines.length
    ? lines.join(" ")
    : "Nothing in the on-site catalog matched that wording.";
  if (desk === "wdbx")
    return `Local retrieval. This is lexical overlap, not the Rust HNSW. ${body}`;
  if (desk === "quesar") return `Local inspect. The model endpoint is not configured. ${body}`;
  return `Local ${desk} desk. The model endpoint is not configured, so this stays on the catalog. ${body}`;
}
