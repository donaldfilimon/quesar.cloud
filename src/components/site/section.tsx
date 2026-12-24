import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** The page column: every section, the header and the footer share it. */
export const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export function Section({
  id,
  title,
  lede,
  note,
  children,
  className,
}: {
  id?: string;
  title?: string;
  lede?: string;
  /** A short qualifier that belongs to the claim, such as "Planning scenario". */
  note?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id && title ? `${id}-title` : undefined}
      className={cn(container, "scroll-mt-20 py-14 sm:py-20", className)}
    >
      {title || lede ? (
        <header className="mb-8 flex max-w-3xl flex-col items-start gap-4 sm:mb-10">
          {note}
          {title ? (
            <h2 id={id ? `${id}-title` : undefined} className="text-2xl sm:text-3xl">
              {title}
            </h2>
          ) : null}
          {lede ? <p className="max-w-2xl text-lg text-muted-foreground">{lede}</p> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** Page opener for inner pages: title, lede and optional actions. */
export function PageHero({
  title,
  lede,
  children,
  compact = false,
}: {
  title: string;
  lede: string;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <header
      className={cn(container, compact ? "pt-10 pb-6 sm:pt-14" : "pt-16 pb-8 sm:pt-24 sm:pb-12")}
    >
      <h1 className={cn("max-w-4xl", compact ? "text-3xl sm:text-4xl" : "text-display")}>
        {title}
      </h1>
      <p
        className={cn(
          "max-w-[62ch] text-muted-foreground",
          compact ? "mt-3 text-base" : "mt-6 text-lg sm:text-xl",
        )}
      >
        {lede}
      </p>
      {children}
    </header>
  );
}

/** One object among peers. Use Card's own header, content and footer when it has more than one part. */
export function Surface({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Card className={className}>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
