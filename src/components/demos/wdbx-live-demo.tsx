import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { CORPUS } from "./wdbx-demo-corpus";
import { WdbxEngine, type Block, type Hit, type QueryStats } from "./wdbx-demo";

const PRESETS = [
  "neural backtracking drift",
  "gpu acceleration apple silicon",
  "empathetic persona routing",
  "lock free concurrency snapshots",
  "encryption right to erasure",
];

/** The in-browser WDBX miniature: type a query, watch real cosine search over
 *  a local corpus with modeled partition labels, an MVCC snapshot counter and
 *  a hash-chained query log. Everything is simulated in this tab: it is not the
 *  Rust engine and reads no WDBX store. Ported from mlai
 *  `src/components/demos/WdbxLiveDemo.tsx` (b6f3686). */
export function WdbxLiveDemo() {
  const engine = useMemo(() => new WdbxEngine(CORPUS), []);
  const [query, setQuery] = useState(PRESETS[0] ?? "");
  const [hits, setHits] = useState<Hit[]>([]);
  const [stats, setStats] = useState<QueryStats | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);

  const run = (q: string) => {
    const text = q.trim();
    if (!text) return;
    const { hits: h, stats: s } = engine.search(text, 5);
    setHits(h);
    setStats(s);
    setBlocks([...engine.blocks].slice(-5));
  };

  // Seed the demo with the first preset once, on the client only (the query
  // stats carry timings and timestamps, so the server render stays empty).
  // The search mutates the engine's query log, so it runs in the effect, never
  // during render; its result is committed on the next microtask. Mount-only
  // on purpose: re-running would clobber whatever the visitor typed.
  useEffect(() => {
    let cancelled = false;
    const seed = (PRESETS[0] ?? "").trim();
    if (!seed) return;
    const { hits: h, stats: s } = engine.search(seed, 5);
    const recent = [...engine.blocks].slice(-5);
    queueMicrotask(() => {
      if (cancelled) return;
      setHits(h);
      setStats(s);
      setBlocks(recent);
    });
    return () => {
      cancelled = true;
    };
  }, [engine]);

  const topScore = hits.length ? Math.max(hits[0]?.score ?? 1e-6, 1e-6) : 1;

  return (
    <Card className="[--card-spacing:--spacing(5)]">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">wdbx live query</CardTitle>
        <CardDescription>
          simulated in-browser · {engine.size} vectors · ℝ^{stats?.dim ?? 256}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(query);
          }}
        >
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="semantic query, such as persona blending weights"
              spellCheck={false}
              aria-label="Semantic query"
              className="h-9"
            />
            <Button type="submit">Query</Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Button
                key={p}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery(p);
                  run(p);
                }}
              >
                {p}
              </Button>
            ))}
          </div>
        </form>

        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[1fr_13rem]">
          <ol className="divide-y border-y" aria-live="polite">
            {hits.map((h) => (
              <li key={h.doc.id} className="flex flex-col gap-2 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-base font-medium">{h.doc.title}</p>
                  <p className="font-mono tabular-nums">{h.score.toFixed(4)}</p>
                </div>
                <p className="text-muted-foreground">{h.doc.text}</p>
                <Progress
                  aria-label={`Cosine score of ${h.doc.title}, relative to the best match`}
                  value={Math.max(4, (h.score / topScore) * 100)}
                />
                <p className="text-muted-foreground">
                  modeled partition {h.partition} · {h.doc.tag} · cosine
                </p>
              </li>
            ))}
          </ol>

          <dl className="grid grid-cols-2 gap-5 lg:grid-cols-1 lg:content-start">
            {[
              {
                v: stats ? stats.ms.toFixed(2) + "ms" : "—",
                k: "scan latency · measured in this tab",
              },
              { v: String(stats?.scanned ?? "—"), k: "vectors scanned" },
              { v: `${stats?.partitionsHit ?? "—"}/4`, k: "modeled partitions" },
              { v: `#${stats?.snapshot ?? "—"}`, k: "mvcc snapshot" },
            ].map((s) => (
              <div key={s.k} className="flex flex-col-reverse justify-end">
                <dt className="text-muted-foreground">{s.k}</dt>
                <dd className="text-xl font-semibold tabular-nums">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </CardContent>
      <CardFooter className="flex-col items-start gap-3">
        <p className="text-muted-foreground">query block chain — each block hashes its parent</p>
        <ol className="flex flex-wrap gap-2">
          {blocks.map((b) => (
            <li key={b.height} className="rounded-lg border bg-background px-3 py-2">
              <span className="block font-mono text-xs">
                #{b.height} · 0x{b.hash}
              </span>
              <span className="block max-w-44 truncate text-xs text-muted-foreground">
                {b.query}
              </span>
            </li>
          ))}
        </ol>
      </CardFooter>
    </Card>
  );
}
