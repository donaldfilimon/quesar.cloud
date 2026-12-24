import { when } from "@/components/console/format";
import { buttonVariants } from "@/components/ui/button";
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
      return <h4 className="text-lg text-foreground">{node.text}</h4>;
    case "text":
      return <p className="whitespace-pre-wrap text-sm text-muted-foreground">{node.text}</p>;
    case "callout":
      return (
        <p
          className={cn(
            "rounded-md border-l-4 bg-muted px-4 py-3 text-sm text-foreground",
            node.tone === "warning" ? "border-warning" : "border-primary",
          )}
        >
          {node.tone === "warning" ? <strong>Warning: </strong> : null}
          {node.text}
        </p>
      );
    case "list":
      return (
        <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
          {node.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case "metric":
      return (
        <div className="rounded-lg bg-muted p-4">
          <p className="text-xs text-muted-foreground">{METRIC_SOURCES[node.source]}</p>
          <p
            className={
              data ? "mt-1 text-2xl text-foreground" : "mt-1 text-sm text-muted-foreground"
            }
          >
            {data ? (data.metrics[node.source] ?? "Unavailable") : PENDING}
          </p>
        </div>
      );
    case "feed": {
      const rows = data?.feeds[node.source];
      return (
        <div className="rounded-lg bg-muted p-4">
          <p className="text-xs text-muted-foreground">{FEED_SOURCES[node.source]}</p>
          {rows && rows.length > 0 ? (
            <ul className="mt-2 grid gap-2">
              {rows.slice(0, node.limit).map((row) => (
                <li key={row.id} className="text-sm text-foreground">
                  {row.label}
                  <span className="block text-xs text-muted-foreground">{when(row.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              {!data ? PENDING : rows ? "Nothing yet." : "Unavailable"}
            </p>
          )}
        </div>
      );
    }
    case "action": {
      const { label, to } = ACTIONS[node.action];
      return (
        <div>
          <Link to={to} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {label}
          </Link>
        </div>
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
    <article className="rounded-xl bg-card p-5 ring-1 ring-border sm:p-6">
      <h3 className="mb-5 text-xl text-foreground">{document.title}</h3>
      <Nodes nodes={document.root} data={data} className="grid gap-4" />
    </article>
  );
}
