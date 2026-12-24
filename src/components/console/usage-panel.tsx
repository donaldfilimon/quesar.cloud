import { useCallback, useEffect, useState } from "react";
import { ChartNoAxesColumnIcon } from "lucide-react";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ChatSurface } from "@/lib/chat-surfaces";
import { getMyUsage, type Usage } from "@/lib/console";
import { staticSite } from "@/lib/static-site";
import { unexpected } from "./format";

const SURFACES: Record<ChatSurface, string> = {
  desk: "Desk",
  console: "Console",
  persona: "Abbey bot",
  agent: "Studio agents",
};
const figure = "text-right tabular-nums";

/** Counts from the owner's audits. A figure the provider did not report is shown as unknown. */
export function UsagePanel() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if (staticSite) return;
    try {
      setUsage(await getMyUsage());
      setError("");
    } catch (cause) {
      setError(unexpected("Your usage could not be loaded right now.", cause));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request settles
    void refresh();
  }, [refresh]);

  if (error) return <ErrorNote onRetry={() => void refresh()}>{error}</ErrorNote>;
  if (!usage) return <LoadingRows label="Loading usage…" />;
  if (usage.groups.length === 0)
    return (
      <EmptyNote icon={ChartNoAxesColumnIcon} title="No audited model replies in the last 30 days.">
        Usage appears here after the first one.
      </EmptyNote>
    );
  return (
    <div className="flex flex-col gap-10">
      <p className="max-w-3xl text-muted-foreground">
        Your audited model replies from the last 30 days. Requests that failed, and audits you
        deleted, are not counted. Token figures are the provider's own, so this is not a bill.
      </p>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg">By model and place</h2>
        <div role="region" aria-label="Usage by model" tabIndex={0} className="overflow-x-auto">
          <Table aria-label="By model and place" className="min-w-[42rem]">
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead>Where</TableHead>
                <TableHead className={figure}>Replies</TableHead>
                <TableHead className={figure}>Tokens in</TableHead>
                <TableHead className={figure}>Tokens out</TableHead>
                <TableHead className={figure}>Average time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.groups.map((group) => {
                const tokens = (value: number) =>
                  group.measured === 0 ? "Unknown" : value.toLocaleString();
                return (
                  <TableRow key={`${group.provider}/${group.model}/${group.surface}`}>
                    <TableCell className="font-medium">
                      {group.provider} / {group.model}
                    </TableCell>
                    <TableCell>
                      {group.surface ? SURFACES[group.surface] : "Lab, drafts and older replies"}
                    </TableCell>
                    <TableCell className={figure}>
                      {group.exchanges.toLocaleString()}
                      {group.measured > 0 && group.measured < group.exchanges ? (
                        <span className="block text-xs text-muted-foreground">
                          tokens known for {group.measured.toLocaleString()}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className={figure}>{tokens(group.inputTokens)}</TableCell>
                    <TableCell className={figure}>{tokens(group.outputTokens)}</TableCell>
                    <TableCell className={figure}>
                      {group.averageMs === null
                        ? "Unknown"
                        : `${(group.averageMs / 1000).toFixed(1)} s`}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>
      <section className="flex max-w-sm flex-col gap-3">
        <h2 className="text-lg">By day (UTC)</h2>
        <Table aria-label="By day (UTC)">
          <TableHeader>
            <TableRow>
              <TableHead>Day</TableHead>
              <TableHead className={figure}>Replies</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usage.days.map(({ day, exchanges }) => (
              <TableRow key={day}>
                <TableCell>{day}</TableCell>
                <TableCell className={figure}>{exchanges.toLocaleString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
