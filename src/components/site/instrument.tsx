import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Instrument({
  serial,
  status,
  caption,
  className,
  children,
}: {
  serial: string;
  status?: string;
  caption?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <div className="flex items-center justify-between gap-4 border-b px-4 py-3 text-sm">
        <span className="font-medium text-foreground">{serial}</span>
        {status ? <span className="text-muted-foreground">{status}</span> : null}
      </div>
      <div className="relative">{children}</div>
      {caption ? (
        <figcaption className="border-t px-4 py-3 text-sm text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
