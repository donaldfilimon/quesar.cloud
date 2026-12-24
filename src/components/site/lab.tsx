import type { ReactNode } from "react";
import { Link } from "@/framework/router";
import { ChevronRightIcon, InfoIcon } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { ProvTag, type Provenance } from "./prov-tag";

export { CodeBlock } from "./code";

export function Callout({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Alert role="note" className={className}>
      <InfoIcon />
      <AlertTitle>{label}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

/** Steps in order: the numbers are the information. */
export function StepList({ steps }: { steps: readonly { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-x-10 gap-y-8 md:grid-cols-2">
      {steps.map((step, index) => (
        <li key={step.title} className="flex gap-4">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium tabular-nums">
            {index + 1}
          </span>
          <div className="flex flex-col gap-1.5 pt-0.5">
            <h3 className="text-lg">{step.title}</h3>
            <p className="text-muted-foreground">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function FaqList({ items }: { items: readonly { q: string; a: string }[] }) {
  return (
    <Accordion type="multiple" className="max-w-3xl">
      {items.map((item) => (
        <AccordionItem key={item.q} value={item.q}>
          <AccordionTrigger>{item.q}</AccordionTrigger>
          <AccordionContent>{item.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

export function NextUp({ items }: { items: { to: string; label: string; body: string }[] }) {
  return (
    <nav aria-label="Continue" className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <Item key={item.to} asChild variant="outline">
          <Link to={item.to} className="no-underline">
            <ItemContent>
              <ItemTitle className="text-base">{item.label}</ItemTitle>
              <ItemDescription>{item.body}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </ItemActions>
          </Link>
        </Item>
      ))}
    </nav>
  );
}

export function SpecList({
  rows,
}: {
  rows: readonly { k: string; v: string; tag?: Provenance }[];
}) {
  return (
    <dl className="divide-y divide-border border-y border-border">
      {rows.map((row) => (
        <div
          key={row.k}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
        >
          <dt className="text-sm text-muted-foreground">{row.k}</dt>
          <dd className="flex items-center gap-2 text-sm font-medium tabular-nums">
            <span>{row.v}</span>
            {row.tag ? <ProvTag tag={row.tag} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
