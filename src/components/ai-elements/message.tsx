import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Message({
  from,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { from: "user" | "assistant" | "system" }) {
  return (
    <article
      data-role={from}
      className={cn(
        "grid gap-2 rounded-lg px-4 py-3 text-sm leading-relaxed",
        from === "user"
          ? "bg-primary/10 text-foreground"
          : "bg-card text-foreground ring-1 ring-border",
        className,
      )}
      {...props}
    >
      <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted-foreground">
        {from === "user" ? "You" : from === "assistant" ? "Assistant" : "System"}
      </p>
      {children}
    </article>
  );
}

export function MessageContent({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div className={cn("grid gap-3", className)} {...props}>
      {children}
    </div>
  );
}
