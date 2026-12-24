import { useState } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

// Ported from mlai `src/components/demos/ShardingLatencyDemo.tsx` (b6f3686).
// Interactive latency MODEL: L = α + βS/n — fixed overhead plus a scan term
// that parallelizes across partitions. Parameters are illustrative, not
// measured production numbers.
//
// The "model, not product" framing must stay VISIBLE, not just live in this
// comment. On /benchmarks this renders roughly 200px below an architecture
// Distributed sharding is forbidden as a WDBX claim: cluster_rpc.rs explicitly
// says its transport is not sharding. This remains a general partition model.
export function ShardingLatencyDemo() {
  const [n, setN] = useState(8);
  const alpha = 12;
  const betaS = 768;
  const L = alpha + betaS / n;
  const bars = [1, 2, 4, 8, 16, 32];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-4xl font-semibold tracking-tight tabular-nums">
          {L.toFixed(0)}
          <span className="text-lg text-muted-foreground"> ms</span>
        </CardTitle>
        <CardDescription>modeled retrieval latency (illustrative parameters)</CardDescription>
        <CardAction>
          <Badge variant="secondary">{n} partitions (modeled)</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <p className="rounded-lg bg-muted px-3 py-2 font-mono">
          L(n) = {alpha} + {betaS}/{n} = {L.toFixed(1)} ms
        </p>
        <input
          type="range"
          min={1}
          max={32}
          value={n}
          aria-label="Modeled partition count"
          onChange={(e) => setN(+e.currentTarget.value)}
          className="w-full accent-primary"
        />
        <div className="flex h-28 items-end gap-2">
          {bars.map((b) => {
            const v = alpha + betaS / b;
            const pct = (v / (alpha + betaS)) * 100;
            return (
              <button
                key={b}
                type="button"
                aria-label={`Model ${b} partitions`}
                aria-pressed={b === n}
                onClick={() => setN(b)}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-1 rounded-md"
              >
                <span
                  className={cn(
                    "w-full rounded-t-md transition-colors",
                    b === n ? "bg-chart-1" : "bg-border group-hover:bg-input",
                  )}
                  style={{ height: `${pct}%` }}
                />
                <span className={b === n ? "font-medium" : "text-muted-foreground"}>{b}</span>
              </button>
            );
          })}
        </div>
        <p className="text-muted-foreground">
          Splitting a scan across more partitions drives latency toward the fixed overhead α — the
          shape of that curve is the point, and the constants are illustrative rather than benchmark
          results.{" "}
          <strong className="font-medium text-foreground">
            This models how partitioned retrieval scales in general, not a WDBX feature; the active
            cluster RPC source explicitly disclaims sharding.
          </strong>
        </p>
      </CardContent>
    </Card>
  );
}
