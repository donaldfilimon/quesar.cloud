import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
import { Link } from "@/framework/router";
import { AppLink } from "./app-link";
import { NextUp } from "./lab";
import { container } from "./section";
import { StatusBadge } from "./status-badge";
import { ProvTag, type Provenance } from "./prov-tag";
import { type StatusKind } from "@/lib/site-identity";
import { personas } from "@/lib/mlai/categories/personas";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type CopyItem = {
  title: string;
  body: string;
  status?: StatusKind;
  /** A short fact about the entry, such as its type or date. Shown under the text. */
  kicker?: string;
  href?: string;
  note?: string;
};

/**
 * Titled passages. Entries with an `href` are objects to open, so they are drawn as linked
 * items; entries without one are reading matter and stay on the page with a rule above each.
 */
export function CopyGrid({
  items,
  columns = "md:grid-cols-2",
  heading: Heading = "h3",
}: {
  items: readonly CopyItem[];
  columns?: string;
  /** "h2" where the section around the grid has no title of its own. */
  heading?: "h2" | "h3";
}) {
  if (items.some((item) => item.href)) {
    return (
      <ul className={cn("grid gap-3", columns)}>
        {items.map((item) => (
          <li key={item.title} className="flex">
            <LinkItem
              heading={Heading}
              to={item.href}
              title={item.title}
              body={item.body}
              status={item.status}
            >
              {[item.kicker, item.note].filter(Boolean).join(" · ")}
            </LinkItem>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={cn("grid gap-x-10 gap-y-8", columns)}>
      {items.map((item) => (
        <li key={item.title} className="flex flex-col gap-2 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Heading className="text-lg">{item.title}</Heading>
            {item.status ? <StatusBadge status={item.status} /> : null}
          </div>
          <p className="text-muted-foreground">{item.body}</p>
          {item.kicker || item.note ? (
            <p className="text-sm text-muted-foreground">
              {[item.kicker, item.note].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** One thing to open: a heading, what it is, and an optional line of facts (`children`). */
export function LinkItem({
  to,
  title,
  body,
  status,
  heading: Heading = "h3",
  children,
}: {
  to?: string;
  title: string;
  body?: string;
  status?: StatusKind;
  heading?: "h2" | "h3" | "h4";
  children?: ReactNode;
}) {
  const inner = (
    <>
      <ItemContent className="gap-1.5 self-start">
        <ItemTitle className="line-clamp-none flex-wrap text-base">
          <Heading className="text-base font-medium">{title}</Heading>
          {status ? <StatusBadge status={status} /> : null}
        </ItemTitle>
        {body ? <ItemDescription className="line-clamp-none">{body}</ItemDescription> : null}
        {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
      </ItemContent>
      {to ? (
        <ItemActions className="self-start pt-1">
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
        </ItemActions>
      ) : null}
    </>
  );
  if (!to) return <Item variant="outline">{inner}</Item>;
  return (
    <Item asChild variant="outline" className="flex-nowrap p-4">
      <AppLink to={to}>{inner}</AppLink>
    </Item>
  );
}

/** Names from code, commands or formulas, each with what it means. */
export function NamedGrid({
  items,
  columns = "sm:grid-cols-2",
}: {
  items: readonly { name: string; body: string }[];
  columns?: string;
}) {
  return (
    <dl className={cn("grid gap-x-10 gap-y-6", columns)}>
      {items.map((item) => (
        <div key={item.name} className="flex flex-col gap-1.5 border-t pt-3">
          <dt className="font-mono text-sm font-medium break-words">{item.name}</dt>
          <dd className="text-sm text-muted-foreground">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CommandList({ rows }: { rows: readonly { cmd: string; note: string }[] }) {
  return (
    <ul className="divide-y rounded-xl border">
      {rows.map((row) => (
        <li key={row.cmd} className="flex flex-col gap-1 px-4 py-3">
          <code className="font-mono text-sm break-words">{row.cmd}</code>
          <p className="text-sm text-muted-foreground">{row.note}</p>
        </li>
      ))}
    </ul>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  minWidth = "36rem",
}: {
  columns: { header: string; className?: string; cell: (row: T) => ReactNode }[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  minWidth?: string;
}) {
  // `Table` brings its own scroll box, which the keyboard could not reach. This one can be
  // focused, so it holds the table element itself.
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Scrollable data table"
      className="overflow-x-auto rounded-xl border"
    >
      <table data-slot="table" className="w-full text-left text-sm" style={{ minWidth }}>
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => (
              <TableHead key={col.header} className="px-4">
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((col) => (
                <TableCell
                  key={col.header}
                  className={cn("px-4 py-3 align-top whitespace-normal", col.className)}
                >
                  {col.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  );
}

const personaTone = {
  abbey: "text-persona-abbey",
  aviva: "text-persona-aviva",
  abi: "text-persona-abi",
} as const;

/** The three persona roles, each in its own color. */
export function PersonaGrid() {
  return (
    <ul className="grid gap-x-10 gap-y-8 md:grid-cols-3">
      {personas.map((item) => (
        <li key={item.id} className="flex flex-col gap-2 border-t pt-4">
          <h3 className={cn("text-2xl", personaTone[item.color])}>{item.name}</h3>
          <p className="font-medium">{item.role}</p>
          <p className="text-muted-foreground">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

/** One figure with its label and, where it has one, its provenance. */
export function MetricCard({
  k,
  v,
  note,
  sub,
  children,
}: {
  k: string;
  v: string;
  note?: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="text-sm text-muted-foreground">{k}</p>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">{v}</p>
      {sub ? <p className="text-sm font-medium tabular-nums">{sub}</p> : null}
      {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      {children}
    </div>
  );
}

export function StatGrid({
  cells,
  columns = "sm:grid-cols-2 lg:grid-cols-4",
}: {
  cells: readonly { k: string; v: string; tag?: Provenance }[];
  columns?: string;
}) {
  return (
    <div className={cn("grid gap-x-8 gap-y-6", columns)}>
      {cells.map((cell) => (
        <MetricCard key={cell.k} k={cell.k} v={cell.v}>
          {cell.tag ? <ProvTag tag={cell.tag} /> : null}
        </MetricCard>
      ))}
    </div>
  );
}

/** Statements that are longer than a label: the claim on the left, its evidence beside it. */
export function TruthList({
  items,
  heading: Heading = "h3",
}: {
  items: readonly { title: string; body: string }[];
  heading?: "h2" | "h3";
}) {
  return (
    <ul className="divide-y border-y">
      {items.map((item) => (
        <li key={item.title} className="grid gap-x-10 gap-y-2 py-6 md:grid-cols-[2fr_3fr]">
          <Heading className="text-lg">{item.title}</Heading>
          <p className="max-w-2xl text-muted-foreground">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}

export function BulletList({
  items,
  columns = "sm:grid-cols-2",
}: {
  items: readonly string[];
  columns?: string;
}) {
  return (
    <ul className={cn("grid list-disc gap-x-10 gap-y-2 pl-5 marker:text-input", columns)}>
      {items.map((item) => (
        <li key={item} className="pl-1">
          {item}
        </li>
      ))}
    </ul>
  );
}

export function HeroStatus({ status, note }: { status: StatusKind; note?: string }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <StatusBadge status={status} />
      {note ? <span className="text-sm text-muted-foreground">{note}</span> : null}
    </div>
  );
}

/** The hero's plain statement of what exists today, with the source that supports it. */
export function HeroAvailability({ children, source }: { children: ReactNode; source?: string }) {
  return (
    <div className="mt-6 flex max-w-[62ch] flex-col items-start gap-1 border-l-2 pl-4">
      <p>{children}</p>
      {source ? (
        <Button asChild variant="link" className="px-0 text-link">
          <a href={source} target="_blank" rel="noreferrer">
            Inspect the source behind this page
          </a>
        </Button>
      ) : null}
    </div>
  );
}

export function ChipRow({ items }: { items: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="flex">
          <Badge variant="secondary">{item}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={1.5}
      value={value}
      onValueChange={(next) => {
        // Radix clears the value when the pressed option is pressed again; one is always on.
        if (next) onChange(next as T);
      }}
      aria-label={label}
      className="flex-wrap"
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function Pager({
  index,
  prev,
  next,
}: {
  index?: { to: string; label: string };
  prev?: { to: string; label: string };
  next?: { to: string; label: string };
}) {
  return (
    <div className="mt-12 flex flex-col items-start gap-2 border-t pt-6">
      {[prev, next, index].map((item) =>
        item ? (
          <Button
            key={item.to}
            asChild
            variant="link"
            className="h-auto px-0 text-left whitespace-normal"
          >
            <Link to={item.to as never}>{item.label}</Link>
          </Button>
        ) : null,
      )}
    </div>
  );
}

export function PageClose({
  primary,
  secondary,
  next,
}: {
  primary?: { to: string; label: string };
  secondary?: { to: string; label: string }[];
  next?: { to: string; label: string; body: string }[];
}) {
  return (
    <section className={cn(container, "pt-4 pb-16 sm:pb-24")}>
      <div className="flex flex-col gap-8 border-t pt-10">
        {primary || secondary?.length ? (
          <div className="flex flex-wrap gap-3">
            {primary ? (
              <Button asChild>
                <Link to={primary.to as never}>{primary.label}</Link>
              </Button>
            ) : null}
            {secondary?.map((item) => (
              <Button key={item.to} asChild variant="outline">
                <Link to={item.to as never}>{item.label}</Link>
              </Button>
            ))}
          </div>
        ) : null}
        {next ? <NextUp items={next} /> : null}
      </div>
    </section>
  );
}
