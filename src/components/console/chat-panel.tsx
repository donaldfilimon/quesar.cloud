import { ChatLayout } from "@/components/ai-elements/chat-layout";
import { StreamChat } from "@/components/ai-elements/stream-chat";
import { Button } from "@/components/ui/button";
import { AiConsentPanel } from "./ai-consent-panel";
import { ConversationHistory } from "./conversation-history";
import { useAiConsent } from "./use-ai-consent";
import { useConversations } from "./use-conversations";

export function ChatPanel({ onOpenAudits }: { onOpenAudits: () => void }) {
  const consent = useAiConsent();
  const { ready } = consent;
  const conversations = useConversations("console");
  const { current } = conversations;

  return (
    <div className="flex flex-col gap-8">
      <AiConsentPanel consent={consent} busy={false} />
      <ChatLayout history={<ConversationHistory conversations={conversations} />}>
        <section aria-label="Audited generation" className="flex flex-col items-start gap-4">
          <div className="w-full">
            <StreamChat
              key={current.id}
              surface="console"
              conversationId={current.id}
              history={current.record?.messages}
              ready={ready}
              maxLength={16_000}
              hint="A model reply is shown only after its encrypted audit record is stored. If sealing fails, the reply is withheld."
              placeholder="Draft a safe rollout plan for a private retrieval agent that summarizes internal research notes."
              empty="No turns yet. Generate with a sealed audit on the server deployment."
              disabledReason={
                ready ? undefined : "Accept the current conversation audit policy before chatting."
              }
              onAudited={() => void conversations.refresh()}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onOpenAudits}>
            View audits
          </Button>
        </section>
      </ChatLayout>
    </div>
  );
}
