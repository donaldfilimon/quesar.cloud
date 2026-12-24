// Ported from mlai `apps/mlai/lib/quasar-screens.tsx` (`QuasarSite`) at b6f3686.
// Quesar changes: the feed cursor lives in one ref applied through
// `applyEventPage` (so a poll that returns after an edit reset is discarded),
// polls never overlap, and an uncertain action offers the Retry the
// connection asks for.
import { Link } from "@/framework/router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { LoadingRows } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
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
        <Button asChild variant="outline">
          <Link to="/quasar/sites">Back to sites</Link>
        </Button>
      </QuasarFrame>
    );
  }

  return (
    <QuasarFrame
      title={site?.name ?? "Loading site…"}
      lede={
        site
          ? `~/.quasar/sites/${site.slug}, created ${formatDate(site.createdAt)}. The feed and preview state are polled from the service every second.`
          : "Reading this site from the service."
      }
      actions={
        <Button asChild variant="outline">
          <Link to="/quasar/sites">Back to sites</Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {pollError && !site && isUnreachable(pollError) ? (
          <ServiceUnreachable origin={origin} error={pollError} onRetry={() => void poll()} />
        ) : null}
        {pollError && site ? (
          <Notice tone="warn" title="Lost contact">
            <p>
              The last poll failed ({errorText(pollError)}). Showing the state last read; it is
              retrying every second.
            </p>
          </Notice>
        ) : null}
        {pollError && !site && !isUnreachable(pollError) ? (
          <Notice tone="error" title="The service refused the request">
            <p>{errorText(pollError)}</p>
          </Notice>
        ) : null}

        {actionError || uncertain ? (
          <Notice tone="error" title={uncertain ? "Outcome unknown" : "Action failed"}>
            {actionError ? <p>{errorText(actionError)}</p> : null}
            {uncertain ? (
              <>
                <p>
                  The last action may or may not have reached the service. Refresh state before
                  taking another action.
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
        {site ? (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2>Status</h2>
                  </CardTitle>
                  <CardAction>
                    <SiteStatusBadge status={site.status} />
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  {site.job ? (
                    <p className="text-muted-foreground">
                      Job <span className="font-mono text-xs break-all">{site.job.id}</span>:{" "}
                      {site.job.outcome ?? "running or draining"}. Cancel/failure retains partial
                      files, not a rollback. Inspect the project before an explicit edit retry.
                    </p>
                  ) : null}
                  {site.lastError ? (
                    <p className="text-destructive">Last error: {site.lastError}</p>
                  ) : null}
                  {site.cleanupPending ? (
                    <p className="text-destructive">
                      Cleanup pending. Accepted writes are draining; edits and deletion remain
                      fenced.
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm">Prompts</h3>
                    <ol className="flex flex-col divide-y border-y">
                      {site.promptHistory.map((entry, index) => (
                        <li key={`${entry.at}-${index}`} className="flex flex-col gap-1 py-3">
                          <p className="break-words whitespace-pre-wrap">{entry.prompt}</p>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(entry.at)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </CardContent>
                {site.status === "generating" && site.job ? (
                  <CardFooter className="justify-end">
                    <Button
                      type="button"
                      variant="outline"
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
                  </CardFooter>
                ) : null}
              </Card>

              <form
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
                <Card>
                  <CardHeader>
                    <CardTitle>
                      <h2>Edit</h2>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Field>
                      <FieldLabel htmlFor="quasar-edit-prompt">Change request</FieldLabel>
                      <Textarea
                        id="quasar-edit-prompt"
                        value={editPrompt}
                        maxLength={4000}
                        rows={4}
                        placeholder="Add a colophon with the fonts used."
                        onChange={(event) => setEditPrompt(event.target.value)}
                      />
                      {generating ? (
                        <FieldDescription>
                          A job is running. The service refuses edits until it finishes.
                        </FieldDescription>
                      ) : null}
                    </Field>
                  </CardContent>
                  <CardFooter className="justify-end">
                    <Button
                      type="submit"
                      disabled={!editValid || generating || uncertain || busy !== null}
                    >
                      {busy === "edit" ? <Spinner data-icon="inline-start" /> : null}
                      {busy === "edit" ? "Sending…" : "Send edit"}
                    </Button>
                  </CardFooter>
                </Card>
              </form>
            </div>

            <div className="flex min-w-0 flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2>Preview</h2>
                  </CardTitle>
                  <CardAction>
                    <Badge variant="outline" className={running ? "text-success" : undefined}>
                      {preview ? preview.state : "unknown"}
                      {preview?.port ? `, port ${preview.port}` : ""}
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <p className="text-muted-foreground">
                    Starting runs a protected Next development preview for this site on the service
                    machine and can take up to two minutes the first time.
                  </p>
                  {href && running ? (
                    <div className="flex flex-col gap-2">
                      <code className="block overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-sm">
                        {href}
                      </code>
                      <p className="text-muted-foreground">
                        Open the preview in a new tab to establish a protected session. Sessions
                        expire after 30 minutes and are revoked when the preview stops.
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      {preview?.state === "crashed"
                        ? "The preview server exited. Its last log lines are below."
                        : preview?.state === "starting"
                          ? "The preview server is starting."
                          : "No preview running."}
                    </p>
                  )}
                  {preview && preview.logTail.length > 0 ? (
                    // Keyed by state so a crash opens the log it points at.
                    <Collapsible
                      key={preview.state === "crashed" ? "crashed" : "log"}
                      defaultOpen={preview.state === "crashed"}
                    >
                      <CollapsibleTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="group/log -ml-2.5"
                        >
                          Preview log
                          <ChevronDownIcon
                            data-icon="inline-end"
                            className="transition-transform group-data-[state=open]/log:rotate-180"
                          />
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-2">
                        <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
                          {preview.logTail.join("\n")}
                        </pre>
                      </CollapsibleContent>
                    </Collapsible>
                  ) : null}
                </CardContent>
                <CardFooter className="flex-wrap justify-end gap-2">
                  {href && running ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        void openPreview(id).catch(setActionError);
                      }}
                    >
                      Open in a new tab
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy !== null || uncertain || !preview || preview.state === "stopped"}
                    onClick={() => act("stop", () => previewStop(id), setPreview)}
                  >
                    {busy === "stop" ? "Stopping…" : "Stop preview"}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy !== null || uncertain || running}
                    onClick={() => act("start", () => previewStart(id), setPreview)}
                  >
                    {busy === "start" ? <Spinner data-icon="inline-start" /> : null}
                    {busy === "start" ? "Starting…" : "Start preview"}
                  </Button>
                </CardFooter>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2>Generation feed</h2>
                  </CardTitle>
                  <CardDescription>
                    Events buffered by the service for the latest job (cursor {feed.next}).
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <FeedList events={feed.events} />
                </CardContent>
              </Card>
            </div>
          </div>
        ) : !pollError ? (
          <LoadingRows label="Reading this site from the service…" />
        ) : null}
      </div>
    </QuasarFrame>
  );
}

function FeedList({ events }: { events: GenerationEvent[] }) {
  if (events.length === 0) {
    return <p className="text-muted-foreground">No events buffered for the latest job.</p>;
  }
  return (
    <ol className="flex max-h-[28rem] flex-col gap-1.5 overflow-auto" aria-live="polite">
      {events.map((event, index) => (
        <li
          key={index}
          className={cn(
            event.type === "text" ? "break-words whitespace-pre-wrap" : "font-mono text-xs",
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
