import { Link } from "@/framework/router";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { CheckIcon, LinkIcon, MinusIcon } from "lucide-react";
import { toast } from "sonner";
import { architectureNodes, layerCopy, type ArchNode } from "@/lib/mlai/categories/architecture";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/site/status-badge";
import { Instrument } from "@/components/site/instrument";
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
import { Hint } from "@/components/site/hint";

const DESKTOP_ORDER = [
  ["user"],
  ["quesar"],
  ["abi", "tools"],
  ["router", "context"],
  ["wdbx"],
  ["memory", "embed", "provenance"],
  ["compute"],
  ["output"],
];

function nodeById(id: string): ArchNode {
  const found = architectureNodes.find((n) => n.id === id);
  if (!found) throw new Error(`Unknown architecture node: ${id}`);
  return found;
}

export function ArchitectureDiagram({
  compact = false,
  selectedId,
  onSelect,
}: {
  compact?: boolean;
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  const [internal, setInternal] = useState(selectedId ?? "quesar");
  const labelId = useId();
  const selected = selectedId ?? internal;
  const node = useMemo(() => nodeById(selected), [selected]);

  // Remember the last controlled selection so the diagram keeps it if the
  // parent stops controlling (adjusted during render, not in an effect).
  const [prevSelectedId, setPrevSelectedId] = useState(selectedId);
  if (selectedId !== prevSelectedId) {
    setPrevSelectedId(selectedId);
    if (selectedId) setInternal(selectedId);
  }

  const select = useCallback(
    (id: string) => {
      setInternal(id);
      onSelect?.(id);
    },
    [onSelect],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const target = event.target as HTMLElement | null;
      if (!target?.dataset.nodeId) return;
      const ids = architectureNodes.map((n) => n.id);
      const index = ids.indexOf(target.dataset.nodeId);
      if (index < 0) return;
      event.preventDefault();
      const next =
        event.key === "ArrowRight"
          ? ids[(index + 1) % ids.length]
          : ids[(index - 1 + ids.length) % ids.length];
      select(next);
      document.getElementById(`arch-node-${next}`)?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Instrument serial="quesar · architecture" status="Arrow keys move between nodes">
        <div
          role="listbox"
          aria-labelledby={labelId}
          aria-activedescendant={`arch-node-${selected}`}
          className="p-3 sm:p-4"
        >
          <p id={labelId} className="sr-only">
            Architecture. Use arrow keys to move between components. Enter selects. The inspector
            lists what is current in source versus what is not claimed.
          </p>
          <div className="hidden flex-col items-stretch gap-0 md:flex">
            {DESKTOP_ORDER.map((row, rowIndex) => (
              <div key={row.join("-")}>
                <div
                  className={cn(
                    "grid gap-2",
                    row.length === 1 && "grid-cols-1 place-items-center",
                    row.length === 2 && "grid-cols-2",
                    row.length === 3 && "grid-cols-3",
                  )}
                >
                  {row.map((id) => (
                    <NodeButton
                      key={id}
                      node={nodeById(id)}
                      selected={selected === id}
                      onSelect={select}
                    />
                  ))}
                </div>
                {rowIndex < DESKTOP_ORDER.length - 1 ? <FlowRail /> : null}
              </div>
            ))}
          </div>

          <ol role="presentation" className="flex flex-col gap-2 md:hidden">
            {architectureNodes.map((item, index) => (
              <li key={item.id} role="presentation">
                <NodeButton node={item} selected={selected === item.id} onSelect={select} stacked />
                {index < architectureNodes.length - 1 ? (
                  <div className="mx-auto mt-2 h-3 w-px bg-input" aria-hidden="true" />
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </Instrument>

      <Card aria-live="polite" className="self-start text-base [--card-spacing:--spacing(5)]">
        <CardHeader>
          <CardTitle>
            <h2 className="text-2xl">{node.name}</h2>
          </CardTitle>
          <CardDescription className="text-base">{layerCopy[node.layer]}</CardDescription>
          <CardAction>
            <StatusBadge status={node.status} />
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <p>{compact ? node.summary : node.detail}</p>
          <CapabilityList title="Current in source" items={node.implemented} current />
          <CapabilityList title="Not claimed" items={node.notClaimed} />
        </CardContent>
        <CardFooter className="flex-wrap gap-2">
          <Button asChild>
            <Link to="/console" search={{ node: node.id }}>
              Save a field note
            </Link>
          </Button>
          {compact ? (
            <Button asChild variant="outline">
              <Link to="/architecture" search={{ node: node.id }}>
                Open full architecture
              </Link>
            </Button>
          ) : null}
          {node.href ? (
            <Button asChild variant="outline">
              <Link to={node.href}>Read the {node.name} page</Link>
            </Button>
          ) : null}
          <Hint label="Copy a shareable URL for this node">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const url = `${window.location.origin}/architecture?node=${node.id}`;
                void navigator.clipboard.writeText(url).then(
                  () => toast.success("Node link copied."),
                  () => toast.error("Could not copy the node link."),
                );
              }}
            >
              <LinkIcon data-icon="inline-start" />
              Copy node link
            </Button>
          </Hint>
        </CardFooter>
      </Card>
    </div>
  );
}

function FlowRail() {
  return (
    <div
      className="relative mx-auto h-6 w-0.5 overflow-hidden rounded-full bg-border"
      aria-hidden="true"
    >
      <span className="absolute inset-x-0 top-0 hidden h-2 animate-flow bg-foreground motion-safe:block" />
    </div>
  );
}

function NodeButton({
  node,
  selected,
  onSelect,
  stacked,
}: {
  node: ArchNode;
  selected: boolean;
  onSelect: (id: string) => void;
  stacked?: boolean;
}) {
  return (
    <button
      type="button"
      id={`arch-node-${node.id}${stacked ? "-m" : ""}`}
      role="option"
      aria-selected={selected}
      data-node-id={node.id}
      onClick={() => onSelect(node.id)}
      onFocus={() => onSelect(node.id)}
      className={cn(
        "w-full rounded-lg border bg-background px-3 py-2.5 text-left transition-colors",
        !stacked && "max-w-md",
        selected ? "border-foreground bg-muted" : "hover:bg-muted",
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{node.name}</span>
        <StatusBadge status={node.status} />
      </span>
      <span className="mt-1 block text-sm leading-snug text-muted-foreground">{node.summary}</span>
    </button>
  );
}

function CapabilityList({
  title,
  items,
  current = false,
}: {
  title: string;
  items: string[];
  current?: boolean;
}) {
  const Icon = current ? CheckIcon : MinusIcon;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base">{title}</h3>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5 text-sm text-muted-foreground">
            <Icon
              className={cn("mt-0.5 size-4 shrink-0", current && "text-success")}
              aria-hidden="true"
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
