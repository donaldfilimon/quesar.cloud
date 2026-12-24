import { useCallback, useEffect, useState } from "react";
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
const cell = "px-3 py-2 text-left";
const figure = "px-3 py-2 text-right tabular-nums";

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

  if (error)
    return (
      <p role="alert" className="text-sm text-warning">
        {error}{" "}
        <button type="button" className="underline" onClick={() => void refresh()}>
          Retry
        </button>
      </p>
    );
  if (!usage) return <p className="text-sm text-muted-foreground">Loading usage…</p>;
  if (usage.groups.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No audited model replies in the last 30 days. Usage appears here after the first one.
      </p>
    );
  return (
    <div className="grid gap-10">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Your audited model replies from the last 30 days. Requests that failed, and audits you
        deleted, are not counted. Token figures are the provider's own, so this is not a bill.
      </p>
      <div className="overflow-x-auto" role="region" aria-label="Usage by model" tabIndex={0}>
        <table className="w-full min-w-[42rem] text-sm">
          <caption className="mb-3 text-left font-medium text-foreground">
            By model and place
          </caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className={cell}>
                Model
              </th>
              <th scope="col" className={cell}>
                Where
              </th>
              <th scope="col" className={figure}>
                Replies
              </th>
              <th scope="col" className={figure}>
                Tokens in
              </th>
              <th scope="col" className={figure}>
                Tokens out
              </th>
              <th scope="col" className={figure}>
                Average time
              </th>
            </tr>
          </thead>
          <tbody>
            {usage.groups.map((group) => {
              const tokens = (value: number) =>
                group.measured === 0 ? "Unknown" : value.toLocaleString();
              return (
                <tr
                  key={`${group.provider}/${group.model}/${group.surface}`}
                  className="border-b border-border"
                >
                  <th scope="row" className={`${cell} font-normal text-foreground`}>
                    {group.provider} / {group.model}
                  </th>
                  <td className={cell}>
                    {group.surface ? SURFACES[group.surface] : "Lab, drafts and older replies"}
                  </td>
                  <td className={figure}>
                    {group.exchanges.toLocaleString()}
                    {group.measured > 0 && group.measured < group.exchanges ? (
                      <span className="block text-xs text-muted-foreground">
                        tokens known for {group.measured.toLocaleString()}
                      </span>
                    ) : null}
                  </td>
                  <td className={figure}>{tokens(group.inputTokens)}</td>
                  <td className={figure}>{tokens(group.outputTokens)}</td>
                  <td className={figure}>
                    {group.averageMs === null
                      ? "Unknown"
                      : `${(group.averageMs / 1000).toFixed(1)} s`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <table className="w-full max-w-sm text-sm">
        <caption className="mb-3 text-left font-medium text-foreground">By day (UTC)</caption>
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className={cell}>
              Day
            </th>
            <th scope="col" className={figure}>
              Replies
            </th>
          </tr>
        </thead>
        <tbody>
          {usage.days.map(({ day, exchanges }) => (
            <tr key={day} className="border-b border-border">
              <th scope="row" className={`${cell} font-normal text-foreground`}>
                {day}
              </th>
              <td className={figure}>{exchanges.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
