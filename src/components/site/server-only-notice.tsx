import { InfoIcon } from "lucide-react";
import { Link } from "@/framework/router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/**
 * Shown in the static GitHub Pages build wherever a feature needs the server
 * deployment (sign-in, console, admin, profile, connectors, model calls).
 * The full variant is always a page's whole content, so it owns the h1.
 */
export function ServerOnlyNotice({
  feature,
  className = "",
  compact = false,
}: {
  feature: string;
  className?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <Alert role="note" className={className}>
        <InfoIcon />
        <AlertTitle>Static preview</AlertTitle>
        <AlertDescription>
          {feature} requires the server deployment, which is not live here.
        </AlertDescription>
      </Alert>
    );
  }

  // `data-server-only-page` keeps the page out of the generated sitemap
  // (scripts/sitemap.ts), and the hoisted robots meta keeps it out of indexes
  // reached through links: on the static host it has nothing to index.
  return (
    <div
      className={`mx-auto my-16 max-w-2xl px-4 sm:my-24 sm:px-6 ${className}`}
      role="note"
      data-server-only-page=""
    >
      <meta name="robots" content="noindex" />
      <Badge variant="secondary">Static preview</Badge>
      <h1 className="mt-4 text-3xl sm:text-4xl">{feature} runs on the server deployment.</h1>
      <p className="mt-4 text-muted-foreground">
        This copy of quesar.cloud is a static site, so there is no sign-in, database, or model call
        behind it. Sign-in, the console, admin review, profile, workspace connectors and chat need
        the server deployment, which is not live yet. Everything public on this site works as-is.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/">Home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/contact">Contact</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/docs">Docs</Link>
        </Button>
      </div>
    </div>
  );
}
