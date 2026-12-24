import type { ReactNode } from "react";

/** The chat beside its history: a side column on wide screens, below the chat on small ones. */
export function ChatLayout({ history, children }: { history: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="order-last min-w-0 lg:order-none">{history}</aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
