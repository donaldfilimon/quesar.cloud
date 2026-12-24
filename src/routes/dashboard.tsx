import { ChatLayout } from "@/components/ai-elements/chat-layout";
import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AppFrame } from "@/components/app/app-frame";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { ConversationHistory } from "@/components/console/conversation-history";
import { useConversations } from "@/components/console/use-conversations";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { createFileRoute, Link } from "@/framework/router";
import { useState } from "react";
import { RequireSession } from "@/lib/auth/gates";
import { desks, type DeskId } from "@/lib/systems";
import { pageHead } from "@/lib/seo";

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
    <AppFrame
      wide
      title={`Hello, ${name}.`}
      lede="Abbey, Aviva, Abi, Quesar, and WDBX answer through one audited API. WDBX here is lexical catalog retrieval, not the Rust index."
      actions={
        <Button asChild variant="outline" size="sm">
          <Link to="/console">Console</Link>
        </Button>
      }
    >
      <AiConsentPanel consent={consent} busy={false} />
      <ChatLayout
        history={
          <ConversationHistory
            conversations={conversations}
            variantName={(variant) => desks.find((item) => item.id === variant)?.name ?? variant}
            onOpen={(record) =>
              setDesk(desks.find((item) => item.id === record.variant)?.id ?? "abbey")
            }
          />
        }
      >
        <section aria-label={`${current.name} desk`} className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={1}
              aria-label="Desk"
              className="flex-wrap"
              value={desk}
              onValueChange={(value) => {
                const next = desks.find((item) => item.id === value);
                if (next) chooseDesk(next.id);
              }}
            >
              {desks.map((item) => (
                <ToggleGroupItem
                  key={item.id}
                  value={item.id}
                  className="px-3 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {item.name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="max-w-[66ch] text-sm text-muted-foreground">{current.line}</p>
          </div>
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
        </section>
      </ChatLayout>
    </AppFrame>
  );
}
