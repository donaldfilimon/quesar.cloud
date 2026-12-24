import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Conversation({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      className={cn("grid max-h-[min(36rem,60vh)] gap-3 overflow-y-auto pr-1", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function ConversationEmpty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
