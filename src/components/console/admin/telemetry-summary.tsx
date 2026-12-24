import { useCallback, useEffect, useState } from "react";
import { ActivityIcon } from "lucide-react";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminTelemetry, type TelemetrySummary } from "@/lib/console";
import { unexpected } from "../format";

/** Counts of anonymous telemetry events plus the inquiry open→success conversion (mlai `telemetry/summary`). */
export function TelemetrySummaryPanel() {
  const [summary, setSummary] = useState<TelemetrySummary | null>(null);
  const [error, setError] = useState("");

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  const fetchSummary = useCallback(
    () =>
      adminTelemetry().then(
        (result) => {
          if (!result.ok) setError(result.message);
          else setSummary(result.summary);
        },
        (cause: unknown) => {
          setError(unexpected("Couldn't load usage data. Refresh to retry.", cause));
        },
      ),
    [],
  );

  const load = () => {
    setError("");
    void fetchSummary();
  };

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const entries = summary ? Object.entries(summary.events) : [];
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-muted-foreground">
        Raw counts from the <code className="font-mono text-xs">telemetry_events</code> table since
        it was created. No user id and no IP address are stored. These are site-usage counts, not a
        benchmark.
      </p>
      {error ? <ErrorNote onRetry={load}>{error}</ErrorNote> : null}
      {!summary && !error ? <LoadingRows label="Loading usage data…" /> : null}
      {summary ? (
        <>
          <dl className="grid divide-y rounded-xl border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              ["Inquiry opens", String(summary.conversion.opens)],
              ["Inquiry successes", String(summary.conversion.successes)],
              [
                "Conversion",
                summary.conversion.rate === null
                  ? "no opens yet"
                  : `${(summary.conversion.rate * 100).toFixed(2)}%`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {entries.length === 0 ? (
            <EmptyNote icon={ActivityIcon} title="No telemetry events recorded yet." />
          ) : (
            <div className="max-w-xl">
              <Table aria-label="Events by name">
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead className="text-right">Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map(([event, count]) => (
                    <TableRow key={event}>
                      <TableCell className="font-mono text-xs">{event}</TableCell>
                      <TableCell className="text-right tabular-nums">{count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <Button variant="outline" className="self-start" onClick={load}>
            Refresh
          </Button>
        </>
      ) : null}
    </div>
  );
}
