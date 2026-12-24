import { Link } from "@/framework/router";
import type { ReactNode } from "react";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { AppFrame } from "@/components/app/app-frame";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import type { SiteStatus } from "@/lib/quasar";
import { START_COMMANDS, errorText } from "./util";

export function QuasarFrame({
  title,
  lede,
  actions,
  children,
}: {
  title: string;
  lede: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AppFrame title={title} lede={lede} actions={actions}>
      {children}
    </AppFrame>
  );
}

export function Notice({
  tone = "neutral",
  title,
  children,
  className,
}: {
  tone?: "neutral" | "warn" | "error";
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "neutral" ? InfoIcon : TriangleAlertIcon;
  return (
    <Alert
      role={tone === "error" ? "alert" : "note"}
      variant={tone === "error" ? "destructive" : "default"}
      className={className}
    >
      <Icon className={tone === "warn" ? "text-warning" : undefined} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col items-start gap-3 [&_p:not(:last-child)]:mb-0">
        {children}
      </AlertDescription>
    </Alert>
  );
}

function Command({ children }: { children: string }) {
  return (
    <code className="block max-w-full overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-sm text-foreground">
      {children}
    </code>
  );
}

/** Shown when the service cannot be reached. Never replaced by sample data. */
export function ServiceUnreachable({
  origin,
  error,
  onRetry,
}: {
  origin: string | null;
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <Notice tone="warn" title="Service not reachable">
      <p>
        This browser could not reach the Quasar service at{" "}
        <span className="font-mono text-foreground">{origin ?? "the configured origin"}</span> (
        {errorText(error)}). Nothing below is cached or simulated: with no service there are no
        sites to show.
      </p>
      <p>
        Start it on the machine that should hold the sites. Generation requires the operator&apos;s
        <span className="font-mono"> ANTHROPIC_API_KEY</span> environment variable. The service
        listens on loopback port 4700 (<span className="font-mono">PORT</span> overrides) and keeps
        sites under <span className="font-mono">~/.quasar</span>.
      </p>
      <p>From the canonical quesar.cloud checkout:</p>
      <Command>{START_COMMANDS.sidecar}</Command>
      <p>
        If it runs on another machine, configure its HTTPS endpoint and allowed browser origins,
        then save its origin and pairing token in{" "}
        <Link to="/quasar/settings" className="text-link">
          Settings
        </Link>
        .
      </p>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </Notice>
  );
}

export function SecurityNote() {
  return (
    <Notice tone="warn" title="Pair with your operator-owned service">
      <p>
        The service binds to loopback by default. Site operations require your pairing token and
        browser requests must come from an explicitly allowed origin. Saving the token grants this
        browser access to your sites and generation jobs billed to the operator&apos;s Anthropic
        credentials.
      </p>
      <p>
        Previews open in a new tab on a separate origin for each site, with a temporary private
        session. Stop, delete, or unpair revokes preview access. Remote previews require
        operator-configured HTTPS and wildcard preview DNS; local preview children accept only the
        service&apos;s private transport credential.
      </p>
    </Notice>
  );
}

const statusTone: Record<SiteStatus, string> = {
  idle: "text-success",
  generating: "text-warning",
  error: "text-destructive",
};

export function SiteStatusBadge({ status }: { status: SiteStatus }) {
  return (
    <Badge variant="outline" className={statusTone[status]}>
      {status === "generating" ? <Spinner /> : null}
      {status}
    </Badge>
  );
}
