"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A log that stays at its newest message, unless you have scrolled up to read. */
export function Conversation({
  label,
  count,
  busy,
  children,
}: {
  label: string;
  count: number;
  busy: boolean;
  children: ReactNode;
}) {
  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useEffect(() => {
    following.current = true;
  }, [count]);
  useEffect(() => {
    const box = log.current;
    const talk = box?.firstElementChild;
    if (!box || !talk) return;
    const follow = () => {
      if (following.current) box.scrollTop = box.scrollHeight;
    };
    follow();
    const watch = new ResizeObserver(follow);
    watch.observe(talk);
    return () => watch.disconnect();
  }, []);
  return (
    <div
      ref={log}
      className="log"
      role="log"
      aria-label={label}
      aria-busy={busy}
      tabIndex={0}
      onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        following.current = scrollHeight - scrollTop - clientHeight < 60;
      }}
    >
      <div className="talk">{children}</div>
    </div>
  );
}

export function Message({
  from,
  className,
  children,
}: {
  from: "user" | "assistant";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex w-full gap-3", from === "user" && "justify-end", className)}>
      {children}
    </div>
  );
}

export function MessageContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("flex min-w-0 flex-col", className)}>{children}</div>;
}

export function Suggestions({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex items-center gap-2", className)} {...props} />;
}

export function Suggestion({
  suggestion,
  onClick,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & {
  suggestion: string;
  onClick: (suggestion: string) => void;
}) {
  return (
    <Button
      type="button"
      className={cn("h-11", className)}
      onClick={() => onClick(suggestion)}
      {...props}
    />
  );
}

/** The card around something Abbey made. */
export function Artifact({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("overflow-hidden", className)} {...props} />;
}

export function ArtifactHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex items-center justify-between px-4 pt-3", className)} {...props} />
  );
}

export function ArtifactTitle(props: ComponentProps<"p">) {
  return <p {...props} />;
}

export function ArtifactActions(props: ComponentProps<"div">) {
  return <div className="flex items-center gap-1" {...props} />;
}

export function ArtifactContent(props: ComponentProps<"div">) {
  return <div className="p-4" {...props} />;
}
