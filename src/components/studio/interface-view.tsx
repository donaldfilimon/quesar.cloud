import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { when } from "@/components/console/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/framework/router";
import type { InterfaceData } from "@/lib/studio";
import { ACTIONS, FEED_SOURCES, METRIC_SOURCES } from "@/lib/studio/registry";
import type { InterfaceDocument, InterfaceNode } from "@/lib/studio/documents";
import { cn } from "@/lib/utils";

const PENDING = "Shown after you save";

function Node({ node, data }: { node: InterfaceNode; data: InterfaceData | null }) {
  switch (node.type) {
    case "stack":
      return <Nodes nodes={node.children} data={data} className="grid gap-4" />;
    case "grid":
      return (
        <Nodes
          nodes={node.children}
          data={data}
          className={cn("grid gap-4", node.columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}
        />
      );
    case "heading":
      return <h4 className="font-heading text-base font-medium">{node.text}</h4>;
    case "text":
      return (
        <p className="max-w-[75ch] text-sm whitespace-pre-wrap text-muted-foreground">
          {node.text}
        </p>
      );
    case "callout": {
      const warning = node.tone === "warning";
      return (
        <Alert role="note">
          {warning ? <TriangleAlertIcon className="text-warning!" /> : <InfoIcon />}
          <AlertDescription className="text-foreground">
            {warning ? <strong className="font-medium">Warning: </strong> : null}
            {node.text}
          </AlertDescription>
        </Alert>
      );
    }
    case "list":
      return (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
          {node.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case "metric":
      return (
        <div className="flex flex-col gap-1 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">{METRIC_SOURCES[node.source]}</p>
          <p
            className={
              data
                ? "font-heading text-2xl font-medium tabular-nums"
                : "text-sm text-muted-foreground"
            }
          >
            {data ? (data.metrics[node.source] ?? "Unavailable") : PENDING}
          </p>
        </div>
      );
    case "feed": {
      const rows = data?.feeds[node.source];
      return (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="text-sm font-medium">{FEED_SOURCES[node.source]}</p>
          {rows && rows.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {rows.slice(0, node.limit).map((row) => (
                <li key={row.id} className="text-sm break-words">
                  {row.label}
                  <span className="block text-muted-foreground">{when(row.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {!data ? PENDING : rows ? "Nothing yet." : "Unavailable"}
            </p>
          )}
        </div>
      );
    }
    case "action": {
      const { label, to } = ACTIONS[node.action];
      return (
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link to={to}>{label}</Link>
        </Button>
      );
    }
  }
}

function Nodes({
  nodes,
  data,
  className,
}: {
  nodes: InterfaceNode[];
  data: InterfaceData | null;
  className: string;
}) {
  return (
    <div className={className}>
      {nodes.map((node, index) => (
        <Node key={index} node={node} data={data} />
      ))}
    </div>
  );
}

/** Renders a validated interface document. `data` is null for a draft that is not saved. */
export function InterfaceView({
  document,
  data,
}: {
  document: InterfaceDocument;
  data: InterfaceData | null;
}) {
  return (
    <Card role="article">
      <CardHeader>
        <CardTitle>
          <h3>{document.title}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Nodes nodes={document.root} data={data} className="grid gap-4" />
      </CardContent>
    </Card>
  );
}
