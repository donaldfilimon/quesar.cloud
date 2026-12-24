// Ported from mlai `apps/mlai/lib/quasar-screens.tsx` (`QuasarSite`) at b6f3686.
// Quesar changes: the feed cursor lives in one ref applied through
// `applyEventPage` (so a poll that returns after an edit reset is discarded),
// polls never overlap, and an uncertain action offers the Retry the
// connection asks for.
import { Link } from "@/framework/router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  editSite,
  cancelSite,
  getEvents,
  getSite,
  isUncertain,
  previewHref,
  openPreview,
  previewStart,
  previewStatus,
  previewStop,
  recover,
} from "@/lib/quasar/api";
import {
  applyEventPage,
  EditSiteBody,
  type GenerationEvent,
  type PreviewStatus,
  type Site,
} from "@/lib/quasar";
import { assertMatchingJob } from "@/lib/quasar/connection";
import { cn } from "@/lib/utils";
import { Notice, QuasarFrame, ServiceUnreachable, SiteStatusBadge } from "./shared";
import { errorText, formatDate, isUnreachable, useServiceOrigin } from "./util";

type Feed = { events: GenerationEvent[]; next: number; epoch?: string };
const EMPTY_FEED: Feed = { events: [], next: 0 };
const POLL_MS = 1000;

export function QuasarSiteDetail({ id }: { id: string }) {
  const origin = useServiceOrigin();
  const [site, setSite] = useState<Site | null>(null);
  const [missing, setMissing] = useState(false);
  const [feed, setFeed] = useState<Feed>(EMPTY_FEED);
  const [preview, setPreview] = useState<PreviewStatus | null>(null);
  const [pollError, setPollError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState<null | "edit" | "cancel" | "start" | "stop" | "retry">(null);
  const [editPrompt, setEditPrompt] = useState("");
  const feedRef = useRef<Feed>(EMPTY_FEED);
  const inFlight = useRef(false);

  // One full read of the site, its feed page and its preview. Throws, so the
  // Retry below only clears uncertainty after a read that actually succeeded.
  // State is only set once the first request settles (inside `.then`), so the
  // polling effect below never updates state synchronously.
  const readAll = useCallback(
    () =>
      getSite(id).then(async (nextSite) => {
        const requestedFeed = feedRef.current;
        const since = requestedFeed.next;
        const page = await getEvents(id, since, requestedFeed.epoch);
        if (requestedFeed !== feedRef.current) throw new Error("Feed changed during refresh.");
        assertMatchingJob(nextSite.job?.id, page.job?.id);
        setSite(nextSite);
        setMissing(false);
        feedRef.current = applyEventPage(feedRef.current, since, page, requestedFeed.epoch);
        setFeed(feedRef.current);
        setPreview(await previewStatus(id));
        setPollError(null);
      }),
    [id],
  );

  const poll = useCallback((): Promise<void> => {
    if (inFlight.current) return Promise.resolve();
    inFlight.current = true;
    return readAll()
      .catch((error: unknown) => {
        if (errorText(error) === "not found") setMissing(true);
        setPollError(error);
      })
      .finally(() => {
        inFlight.current = false;
      });
  }, [readAll]);

  // A new origin or site id starts a fresh feed (the effect below re-runs for
  // either): the state resets during render, the cursor ref in the effect.
  const [feedFor, setFeedFor] = useState({ origin, id });
  if (origin !== feedFor.origin || id !== feedFor.id) {
    setFeedFor({ origin, id });
    if (origin) setFeed(EMPTY_FEED);
  }
  useEffect(() => {
    if (!origin) return;
    feedRef.current = EMPTY_FEED;
    void poll();
    const timer = setInterval(() => void poll(), POLL_MS);
    return () => clearInterval(timer);
  }, [origin, poll]);

  function act<T>(
    kind: "edit" | "cancel" | "start" | "stop",
    run: () => Promise<T>,
    done: (value: T) => void,
  ) {
    if (busy) return;
    setBusy(kind);
    setActionError(null);
    run().then(
      (value) => {
        done(value);
        setBusy(null);
      },
      (error: unknown) => {
        setActionError(error);
        setUncertain(isUncertain());
        setBusy(null);
      },
    );
  }

  function retry() {
    if (busy) return;
    setBusy("retry");
    recover(readAll).then(
      () => {
        setUncertain(false);
        setActionError(null);
        setBusy(null);
      },
      (error: unknown) => {
        setActionError(error);
        setBusy(null);
      },
    );
  }

  const generating = site?.status === "generating";
  const editValid = EditSiteBody.safeParse({ prompt: editPrompt.trim() }).success;
  const href = origin ? previewHref(preview?.url ?? null, origin) : null;
  const running = preview?.state === "running";

  if (missing) {
    return (
      <QuasarFrame title="Site not found" lede={`The service has no site with id ${id}.`}>
        <Link to="/quasar/sites" className="text-link">
          Back to sites
        </Link>
      </QuasarFrame>
    );
  }

  return (
    <QuasarFrame
      title={site?.name ?? "Loading site…"}
      lede={
        site
          ? `~/.quasar/sites/${site.slug} · created ${formatDate(site.createdAt)}. The feed and preview state are polled from the service every second.`
          : "Reading this site from the service."
      }
    >
      {pollError && !site && isUnreachable(pollError) ? (
        <ServiceUnreachable origin={origin} error={pollError} onRetry={() => void poll()} />
      ) : null}
      {pollError && site ? (
        <Notice tone="warn" title="Lost contact" className="mb-6">
          <p>
            The last poll failed ({errorText(pollError)}). Showing the state last read; it is
            retrying every second.
          </p>
        </Notice>
      ) : null}
      {pollError && !site && !isUnreachable(pollError) ? (
        <Notice tone="error" title="The service refused the request" className="mb-6">
          <p>{errorText(pollError)}</p>
        </Notice>
      ) : null}

      {site ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="space-y-6">
            <section className="surface p-5" aria-labelledby="quasar-status">
              <div className="flex items-center justify-between gap-3">
                <h2 id="quasar-status" className="text-xl">
                  Status
                </h2>
                <SiteStatusBadge status={site.status} />
              </div>
              {site.lastError ? (
                <p className="mt-2 text-sm text-destructive">Last error: {site.lastError}</p>
              ) : null}
              {site.cleanupPending ? (
                <p className="mt-2 text-sm text-destructive">
                  Cleanup pending. Accepted writes are draining; edits and deletion remain fenced.
                </p>
              ) : null}
              {site.job ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Job {site.job.id}: {site.job.outcome ?? "running or draining"}. Cancel/failure
                  retains partial files, not a rollback. Inspect the project before an explicit edit
                  retry.
                </p>
              ) : null}
              {site.status === "generating" && site.job ? (
                <Button
                  className="mt-3"
                  disabled={busy !== null || uncertain}
                  onClick={() =>
                    act(
                      "cancel",
                      () => cancelSite(id, site.job!.id),
                      () => {
                        void poll();
                      },
                    )
                  }
                >
                  Cancel generation
                </Button>
              ) : null}
              <ol className="mt-4 space-y-2 text-sm text-muted-foreground">
                {site.promptHistory.map((entry, index) => (
                  <li key={`${entry.at}-${index}`}>
                    <span className="font-mono text-xs text-muted-foreground">
                      {formatDate(entry.at)}
                    </span>
                    <p className="mt-0.5 text-foreground">{entry.prompt}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section className="surface p-5" aria-labelledby="quasar-feed">
              <h2 id="quasar-feed" className="text-xl">
                Generation feed
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Events buffered by the service for the latest job (cursor {feed.next}).
              </p>
              <FeedList events={feed.events} />
            </section>

            <section className="surface p-5" aria-labelledby="quasar-edit">
              <h2 id="quasar-edit" className="text-xl">
                Edit
              </h2>
              <form
                className="mt-3 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!editValid || generating || uncertain) return;
                  act(
                    "edit",
                    () => editSite(id, editPrompt.trim()),
                    (next) => {
                      setSite(next);
                      setEditPrompt("");
                      // The service resets the job's buffer; follow it from 0.
                      feedRef.current = EMPTY_FEED;
                      setFeed(EMPTY_FEED);
                    },
                  );
                }}
              >
                <Label htmlFor="quasar-edit-prompt">Change request</Label>
                <Textarea
                  id="quasar-edit-prompt"
                  value={editPrompt}
                  maxLength={4000}
                  rows={4}
                  placeholder="Add a colophon with the fonts used."
                  onChange={(event) => setEditPrompt(event.target.value)}
                />
                <Button
                  type="submit"
                  disabled={!editValid || generating || uncertain || busy !== null}
                >
                  {busy === "edit" ? "Sending…" : "Send edit"}
                </Button>
                {generating ? (
                  <p className="text-xs text-muted-foreground">
                    A job is running. The service refuses edits until it finishes.
                  </p>
                ) : null}
              </form>
            </section>
          </div>

          <section className="surface p-5" aria-labelledby="quasar-preview">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="quasar-preview" className="text-xl">
                Preview
              </h2>
              <span className="text-xs text-muted-foreground">
                {preview ? preview.state : "unknown"}
                {preview?.port ? ` · port ${preview.port}` : ""}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Starting runs a protected Next development preview for this site on the service
              machine and can take up to two minutes the first time.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={busy !== null || uncertain || running}
                onClick={() => act("start", () => previewStart(id), setPreview)}
              >
                {busy === "start" ? "Starting…" : "Start preview"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== null || uncertain || !preview || preview.state === "stopped"}
                onClick={() => act("stop", () => previewStop(id), setPreview)}
              >
                {busy === "stop" ? "Stopping…" : "Stop preview"}
              </Button>
              {href && running ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    void openPreview(id).catch(setActionError);
                  }}
                >
                  Open in a new tab
                </Button>
              ) : null}
            </div>

            {href && running ? (
              <div className="mt-5 overflow-hidden rounded-3xl bg-background ring-1 ring-border">
                <p className="border-b border-border px-4 py-2 font-mono text-xs text-muted-foreground">
                  {href}
                </p>
                <p className="p-4 text-sm text-muted-foreground">
                  Open the preview in a new tab to establish a protected session. Sessions expire
                  after 30 minutes and are revoked when the preview stops.
                </p>
              </div>
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">
                {preview?.state === "crashed"
                  ? "The preview server exited. Its last log lines are below."
                  : preview?.state === "starting"
                    ? "The preview server is starting."
                    : "No preview running."}
              </p>
            )}

            {preview && preview.logTail.length > 0 ? (
              <details className="mt-4" open={preview.state === "crashed"}>
                <summary className="cursor-pointer text-sm text-muted-foreground">
                  Preview log
                </summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-xs text-muted-foreground">
                  {preview.logTail.join("\n")}
                </pre>
              </details>
            ) : null}
          </section>
        </div>
      ) : !pollError ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Reading this site from the service…
        </p>
      ) : null}

      {actionError || uncertain ? (
        <Notice
          tone="error"
          title={uncertain ? "Outcome unknown" : "Action failed"}
          className="mt-6"
        >
          {actionError ? <p>{errorText(actionError)}</p> : null}
          {uncertain ? (
            <>
              <p>
                The last action may or may not have reached the service. Refresh state before taking
                another action.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={retry}
                disabled={busy !== null}
              >
                {busy === "retry" ? "Refreshing…" : "Retry: refresh state"}
              </Button>
            </>
          ) : null}
        </Notice>
      ) : null}
    </QuasarFrame>
  );
}

function FeedList({ events }: { events: GenerationEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted-foreground">No events buffered for the latest job.</p>
    );
  }
  return (
    <ol className="mt-4 max-h-[28rem] space-y-1.5 overflow-auto text-sm" aria-live="polite">
      {events.map((event, index) => (
        <li
          key={index}
          className={cn(
            event.type === "text" ? "whitespace-pre-wrap text-foreground" : "font-mono text-xs",
            event.type === "tool" && "text-muted-foreground",
            event.type === "done" && "text-success",
            event.type === "error" && "text-destructive",
          )}
        >
          {event.type === "text"
            ? event.text
            : event.type === "tool"
              ? `${event.name}${event.path ? ` ${event.path}` : ""}`
              : event.type === "done"
                ? "done"
                : `error: ${event.message}`}
        </li>
      ))}
    </ol>
  );
}
