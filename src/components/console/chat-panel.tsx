import { StreamChat } from "@/components/ai-elements/stream-chat";
import { Button } from "@/components/ui/button";
import { AiConsentPanel } from "./ai-consent-panel";
import { useAiConsent } from "./use-ai-consent";

export function ChatPanel({ onOpenAudits }: { onOpenAudits: () => void }) {
  const consent = useAiConsent();
  const { ready } = consent;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(16rem,0.72fr)_minmax(0,1.28fr)]">
      <aside className="grid content-start gap-4">
        <AiConsentPanel consent={consent} busy={false} />
      </aside>
      <section aria-label="Audited generation" className="grid content-start gap-4">
        <StreamChat
          surface="console"
          ready={ready}
          maxLength={16_000}
          hint="A model reply is shown only after its encrypted audit record is stored. Streaming finishes with a sealed AES-GCM audit; if sealing fails, the reply is discarded."
          placeholder="Draft a safe rollout plan for a private retrieval agent that summarizes internal research notes."
          empty="No turns yet. Generate with a sealed audit on the server deployment."
          disabledReason={
            ready ? undefined : "Accept the current conversation audit policy before chatting."
          }
          onAudited={() => {
            /* toast handled inside StreamChat */
          }}
        />
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onOpenAudits}>
            View audits
          </Button>
        </div>
      </section>
    </div>
  );
}
