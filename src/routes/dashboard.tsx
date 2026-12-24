import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { ConversationHistory } from "@/components/console/conversation-history";
import { useConversations } from "@/components/console/use-conversations";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { createFileRoute, Link } from "@/framework/router";
import { useState } from "react";
import { RequireSession } from "@/lib/auth/gates";
import { desks, type DeskId } from "@/lib/systems";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard")({
  head: () => {
    const head = pageHead(
      "Desk — Quesar",
      "Signed-in desk for Abbey, Aviva, Abi, Quesar, and WDBX. Retrieval is the on-site catalog unless the model endpoint answers.",
    );
    return { meta: [...head.meta, { name: "robots", content: "noindex" }] };
  },
  component: DashboardPage,
});

function DashboardPage() {
  return (
    <RequireSession feature="The desk">
      {(user) => <Desk name={user.displayName ?? user.primaryEmail ?? "operator"} />}
    </RequireSession>
  );
}

function Desk({ name }: { name: string }) {
  const consent = useAiConsent();
  const canAsk =
    consent.ready || Boolean(consent.status && !consent.status.llm.configured && !consent.loading);
  const [desk, setDesk] = useState<DeskId>("abbey");
  const conversations = useConversations("desk");
  const { current: conversation } = conversations;
  // A conversation belongs to one desk, so choosing another starts a new one.
  const chooseDesk = (next: DeskId) => {
    if (next === desk) return;
    setDesk(next);
    conversations.startNew();
  };
  const current = desks.find((item) => item.id === desk) ?? desks[0];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-primary">Signed-in desk</p>
          <h1 className="mt-2 text-3xl tracking-tight sm:text-5xl">Hello, {name}.</h1>
          <p className="mt-3 max-w-[66ch] text-base leading-7 text-foreground">
            Abbey, Aviva, Abi, Quesar, and WDBX answer through one audited API. WDBX here is lexical
            catalog retrieval, not the Rust index.
          </p>
        </div>
        <Link to="/console" className="text-sm text-primary no-underline hover:underline">
          Console
        </Link>
      </header>

      <AiConsentPanel consent={consent} busy={false} />
      <div className="mt-6 flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {desks.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => chooseDesk(item.id)}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm",
              item.id === desk ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="order-last grid content-start gap-8 lg:order-none">
          <ul className="hidden space-y-1 lg:block">
            {desks.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => chooseDesk(item.id)}
                  className={cn(
                    "w-full rounded-lg px-3 py-3 text-left",
                    item.id === desk
                      ? "bg-primary/15 text-foreground"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  <span className="block text-sm font-medium">{item.name}</span>
                  <span className="mt-1 block text-xs leading-5">{item.line}</span>
                </button>
              </li>
            ))}
          </ul>
          <ConversationHistory
            conversations={conversations}
            variantName={(variant) => desks.find((item) => item.id === variant)?.name ?? variant}
            onOpen={(record) =>
              setDesk(desks.find((item) => item.id === record.variant)?.id ?? "abbey")
            }
          />
        </aside>

        <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
          <p className="text-xs text-primary">{current.name}</p>
          <p className="mt-2 text-base leading-7 text-foreground">{current.line}</p>
          <div className="mt-6">
            <StreamChat
              key={conversation.id}
              conversationId={conversation.id}
              history={conversation.record?.messages}
              onAudited={() => void conversations.refresh()}
              surface="desk"
              desk={desk}
              ready={canAsk}
              maxLength={1200}
              hint="Each reply appears once its audit is stored. Catalog sources appear when retrieval hits."
              placeholder={`Ask ${current.name}`}
              empty={`Ask ${current.name}. Without a model endpoint the desk answers from the on-site catalog.`}
              disabledReason={
                canAsk
                  ? undefined
                  : "Accept the audit policy (or wait for status) before a live model call."
              }
            />
          </div>
        </section>
      </div>
    </div>
  );
}
