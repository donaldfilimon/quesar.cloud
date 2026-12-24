/* Console workspace → Sources. The Files panel from mlai's ConsoleWorkspace
   (b6f3686): Google Drive and SharePoint / OneDrive results grouped by source,
   with type filters, a search box and a rows/grid toggle, restyled onto
   quesar's tokens and ui primitives.

   Data arrives through `@/lib/workspace-connectors/sources`, backed by the
   same-origin /api/workspace/* server routes. Provider tokens live server-side
   only; this view never holds one. A source the user has not linked comes back
   as `unconfigured` and renders a Connect link rather than an error. Files open
   at the provider in a new tab, exactly as in mlai. */
import { useHydrated } from "@/framework/router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  Cloud,
  File as FileIcon,
  FileText,
  HardDrive,
  LayoutGridIcon,
  Link2Icon,
  ListIcon,
  Presentation,
  SearchIcon,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { EmptyNote, LoadingRows } from "@/components/app/states";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  connectHref,
  describeCallbackError,
  disconnectProvider,
  fetchConnections,
  type ProviderConnection,
} from "@/lib/workspace-connectors/client";
import {
  DEFAULT_WINDOW,
  KIND_LABEL,
  SOURCE_PROVIDER,
  countByKind,
  filterFiles,
  formatFileSize,
  formatModified,
  liveWorkspaceAdapters,
  loadWorkspaceSources,
  type WorkspaceFile,
  type WorkspaceFileKind,
  type WorkspaceProviderSlug,
  type WorkspaceSourceId,
  type WorkspaceSourceResult,
} from "@/lib/workspace-connectors/sources";

type Connections = Partial<Record<WorkspaceProviderSlug, ProviderConnection>>;

const KIND_ICON: Record<WorkspaceFileKind, LucideIcon> = {
  doc: FileText,
  slides: Presentation,
  sheet: Table2,
  pdf: FileIcon,
  other: FileIcon,
};

const SOURCE_ICON: Record<WorkspaceSourceId, LucideIcon> = {
  "google-drive": HardDrive,
  sharepoint: Cloud,
};

const FILTERS: readonly (readonly [string, WorkspaceFileKind | null])[] = [
  ["All", null],
  [KIND_LABEL.doc, "doc"],
  [KIND_LABEL.slides, "slides"],
  [KIND_LABEL.sheet, "sheet"],
  [KIND_LABEL.pdf, "pdf"],
];

export function WorkspaceSources() {
  const [view, setView] = useState<"rows" | "grid">("rows");
  const [kind, setKind] = useState<WorkspaceFileKind | null>(null);
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<WorkspaceSourceResult[] | null>(null);
  const [connections, setConnections] = useState<Connections>({});
  const [connectionsError, setConnectionsError] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<WorkspaceProviderSlug | null>(null);

  /* The OAuth callback returns here with ?connected=<provider> or ?error=<code>.
     Show it once, then drop it from the address bar. The URL is read on the
     first client render after hydration (the server can't see it, and the
     hydration pass must match the server HTML); the address bar is rewritten
     in the effect once that read has happened. */
  const hydrated = useHydrated();
  const [callbackRead, setCallbackRead] = useState(false);
  if (hydrated && !callbackRead) {
    setCallbackRead(true);
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");
    if (connected === "google" || connected === "microsoft") {
      setNotice({
        tone: "ok",
        text: `${connected === "google" ? "Google Drive" : "SharePoint / OneDrive"} connected.`,
      });
    } else if (error) {
      setNotice({ tone: "error", text: describeCallbackError(error) });
    }
  }

  useEffect(() => {
    if (!callbackRead) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.get("connected") && !params.get("error")) return;
    params.delete("connected");
    params.delete("error");
    const rest = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${rest ? `?${rest}` : ""}`,
    );
  }, [callbackRead]);

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    void loadWorkspaceSources(liveWorkspaceAdapters(), DEFAULT_WINDOW, controller.signal).then(
      (result) => {
        if (live) setSources(result);
      },
    );
    return () => {
      live = false;
      controller.abort();
    };
  }, [reload]);

  /* Which accounts are linked, and which providers the server can offer at all:
     an unavailable provider gets no Connect link, because following it would
     only bounce off missing configuration. */
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    fetchConnections(controller.signal)
      .then((result) => {
        if (!live) return;
        if (result.ok) {
          setConnections(result.providers);
          setConnectionsError(null);
        } else {
          setConnectionsError(result.status);
        }
      })
      .catch(() => {
        /* Aborted or offline; each source still reports its own state. */
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [reload]);

  const disconnect = useCallback(async (provider: WorkspaceProviderSlug) => {
    setBusy(provider);
    try {
      const result = await disconnectProvider(provider);
      const label = provider === "google" ? "Google Drive" : "SharePoint / OneDrive";
      if (!result.ok)
        setNotice({ tone: "error", text: `${label} could not be disconnected. Try again.` });
      else if (result.revoked)
        setNotice({ tone: "ok", text: `${label} disconnected and the grant revoked.` });
      else
        setNotice({
          tone: "ok",
          text:
            provider === "microsoft"
              ? `${label} disconnected. Microsoft has no delegated revoke; remove the app in My Apps to clear the grant.`
              : `${label} disconnected here. The grant could not be revoked at Google; remove it in your Google account settings.`,
        });
    } catch {
      setNotice({ tone: "error", text: "Disconnect failed. Check your connection and try again." });
    } finally {
      setBusy(null);
      setReload((n) => n + 1);
    }
  }, []);

  const allFiles = useMemo(() => (sources ?? []).flatMap((source) => source.files), [sources]);
  const counts = useMemo(() => countByKind(allFiles), [allFiles]);
  const matched = useMemo(() => filterFiles(allFiles, { kind, query }), [allFiles, kind, query]);
  const filtering = kind !== null || query.trim().length > 0;

  return (
    <section aria-labelledby="connected-files-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="connected-files-title" className="text-xl">
            Files
          </h2>
          <p className="text-sm text-muted-foreground">
            {sources === null ? "Loading" : `${matched.length} shown`} from your connected sources,
            last {DEFAULT_WINDOW.days} days, read-only
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <InputGroup className="w-auto flex-1 sm:w-64 sm:flex-none">
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search files"
              aria-label="Search connected files"
            />
          </InputGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={0}
            aria-label="Layout"
            value={view}
            onValueChange={(value) => {
              // Pressing the active option again sends "": one layout is always on.
              if (value === "rows" || value === "grid") setView(value);
            }}
          >
            <ToggleGroupItem value="rows" aria-label="Rows">
              <ListIcon aria-hidden />
            </ToggleGroupItem>
            <ToggleGroupItem value="grid" aria-label="Grid">
              <LayoutGridIcon aria-hidden />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      {notice ? (
        <Alert role="status" variant={notice.tone === "ok" ? "default" : "destructive"}>
          {notice.tone === "ok" ? (
            <CircleCheckIcon className="text-success" />
          ) : (
            <CircleAlertIcon />
          )}
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      ) : null}

      {connectionsError !== null ? (
        <Alert role="note">
          <CircleAlertIcon />
          <AlertDescription>
            {connectionsError === 401
              ? "Sign in again to manage connected sources."
              : `Connection status is unavailable (HTTP ${connectionsError}).`}
          </AlertDescription>
        </Alert>
      ) : null}

      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label="File type"
        className="flex-wrap"
        value={kind ?? "all"}
        onValueChange={(value) => {
          if (value) setKind(FILTERS.find(([, id]) => id === value)?.[1] ?? null);
        }}
      >
        {FILTERS.map(([label, value]) => (
          <ToggleGroupItem key={label} value={value ?? "all"}>
            {label}
            <span className="text-muted-foreground tabular-nums">{counts[label] ?? 0}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {sources === null ? (
        <LoadingRows label="Loading connected sources…" />
      ) : (
        <div className="flex flex-col gap-10">
          {sources.map((source) => (
            <SourceSection
              key={source.source}
              source={source}
              files={filterFiles(source.files, { kind, query })}
              view={view}
              filtering={filtering}
              connection={connections[SOURCE_PROVIDER[source.source]]}
              busy={busy === SOURCE_PROVIDER[source.source]}
              onDisconnect={disconnect}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SourceSection({
  source,
  files,
  view,
  filtering,
  connection,
  busy,
  onDisconnect,
}: {
  source: WorkspaceSourceResult;
  files: WorkspaceFile[];
  view: "rows" | "grid";
  filtering: boolean;
  connection: ProviderConnection | undefined;
  busy: boolean;
  onDisconnect: (provider: WorkspaceProviderSlug) => void;
}) {
  const icon = SOURCE_ICON[source.source];
  const provider = SOURCE_PROVIDER[source.source];

  return (
    <section className="flex flex-col gap-4" aria-label={source.label}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-base">{source.label}</h3>
        <span className="flex-1 text-sm text-muted-foreground">
          {source.status === "ok"
            ? `${files.length} files, ${source.identity === "google" ? "my drive" : "tenant"}`
            : source.status === "unconfigured"
              ? source.message === "reauth_required"
                ? "reconnect required"
                : "not connected"
              : source.status}
        </span>
        {connection?.stored ? (
          <>
            {connection.accountEmail ? (
              <span className="text-sm break-all text-muted-foreground">
                {connection.accountEmail}
              </span>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onDisconnect(provider)}
            >
              {busy ? "Disconnecting…" : "Disconnect"}
            </Button>
          </>
        ) : null}
      </div>

      {source.status === "error" ? (
        <EmptyNote icon={icon} title={`${source.label} could not be reached.`}>
          {source.message ?? "The source returned an error."}
        </EmptyNote>
      ) : source.status === "unconfigured" ? (
        source.message === "reauth_required" || connection?.reason === "reauth_required" ? (
          <ConnectPanel icon={icon} label={source.label} provider={provider} reconnect />
        ) : connection && !connection.configured ? (
          <EmptyNote icon={icon} title={`${source.label} is not available on this deployment.`}>
            {connection.reason === "encryption_not_configured"
              ? "APP_ENCRYPTION_KEY is not set. Tokens cannot be sealed, so connect is off."
              : "No OAuth client configured for this provider"}
          </EmptyNote>
        ) : (
          <ConnectPanel icon={icon} label={source.label} provider={provider} />
        )
      ) : source.files.length === 0 ? (
        <EmptyNote
          icon={icon}
          title={`No files returned for the last ${DEFAULT_WINDOW.days} days.`}
        >
          {source.identity === "microsoft"
            ? "Microsoft 365 is connected. The tenant is empty or out of scope."
            : "The source is connected. Nothing falls in the window."}
        </EmptyNote>
      ) : files.length === 0 && filtering ? (
        <EmptyNote icon={SearchIcon} title="Nothing matches the current filter.">
          {source.files.length} file(s) in this source are hidden by the search or type filter.
        </EmptyNote>
      ) : view === "rows" ? (
        <FileRows label={source.label} files={files} />
      ) : (
        <FileGrid files={files} />
      )}
    </section>
  );
}

function FileRows({ label, files }: { label: string; files: WorkspaceFile[] }) {
  return (
    <Table aria-label={`${label} files`} className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead className="hidden w-32 md:table-cell">Type</TableHead>
          <TableHead className="w-28 sm:w-36">Modified</TableHead>
          <TableHead className="hidden w-24 text-right md:table-cell">Size</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {files.map((file) => {
          const Icon = KIND_ICON[file.kind];
          return (
            <TableRow key={file.id}>
              <TableCell>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex min-w-0 items-center gap-2.5 font-medium underline-offset-4 hover:underline"
                >
                  <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{file.title}</span>
                </a>
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">
                {KIND_LABEL[file.kind]}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatModified(file.modified)}
              </TableCell>
              <TableCell className="hidden text-right text-muted-foreground tabular-nums md:table-cell">
                {formatFileSize(file.sizeBytes)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function FileGrid({ files }: { files: WorkspaceFile[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {files.map((file) => {
        const Icon = KIND_ICON[file.kind];
        return (
          <li key={file.id}>
            <Item asChild variant="outline" className="h-full flex-nowrap">
              <a href={file.url} target="_blank" rel="noreferrer noopener">
                <ItemMedia variant="icon">
                  <Icon aria-hidden />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-2 break-words">{file.title}</ItemTitle>
                  <ItemDescription>
                    {KIND_LABEL[file.kind]}, {formatModified(file.modified)},{" "}
                    {formatFileSize(file.sizeBytes)}
                  </ItemDescription>
                </ItemContent>
              </a>
            </Item>
          </li>
        );
      })}
    </ul>
  );
}

/* A plain link, not a form: the connect route answers with a cross-origin
   redirect to the provider's consent screen. */
function ConnectPanel({
  icon,
  label,
  provider,
  reconnect = false,
}: {
  icon: LucideIcon;
  label: string;
  provider: WorkspaceProviderSlug;
  /** The stored authorization no longer opens (for example after a key rotation). */
  reconnect?: boolean;
}) {
  return (
    <EmptyNote
      icon={icon}
      title={reconnect ? `Reconnect ${label}` : `${label} is not connected`}
      action={
        <>
          <Button asChild size="sm">
            <a href={connectHref(provider)}>
              <Link2Icon data-icon="inline-start" aria-hidden />
              {reconnect ? "Reconnect" : "Connect"} {label}
            </a>
          </Button>
          <p className="text-xs text-muted-foreground">Read-only access. Disconnect any time.</p>
        </>
      }
    >
      {reconnect
        ? `The saved ${label} authorization can no longer be used. Reconnect to see your files again, or disconnect to remove it.`
        : `Connect ${label} to see your recent files here.`}
    </EmptyNote>
  );
}
