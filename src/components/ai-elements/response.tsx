import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Plain streamed markdown-ish response body (whitespace preserved). */
export function Response({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("whitespace-pre-wrap text-sm leading-relaxed text-foreground", className)}
      {...props}
    >
      {children}
    </div>
  );
}
