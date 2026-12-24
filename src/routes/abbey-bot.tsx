import { ChatLayout } from "@/components/ai-elements/chat-layout";
import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { ConversationHistory } from "@/components/console/conversation-history";
import { useConversations } from "@/components/console/use-conversations";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { useState } from "react";
import { createFileRoute } from "@/framework/router";
import { PersonaRouter } from "@/components/apps/persona-router";
import { scoreMessage } from "@/components/apps/persona-score";
import { HeroStatus, PageClose, PageHero, Section } from "@/components/site";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { PERSONA_IDS, type PersonaId } from "@/lib/chat-surfaces";
import { pageHead } from "@/lib/seo";
import { staticSite } from "@/lib/static-site";
import { ServerOnlyNotice } from "@/components/site/server-only-notice";

export const Route = createFileRoute("/abbey-bot")({
  head: () =>
    pageHead(
      "Abbey bot — Quesar",
      "Browser persona-routing illustration with an optional configured server model-request path.",
    ),
  component: AbbeyBotPage,
});

const cap = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

const personaFor = (alpha: number): PersonaId =>
  alpha > 0.55 ? "abbey" : alpha < 0.35 ? "aviva" : "abi";

function AbbeyBotPage() {
  const { user } = useCurrentUserState();
  const consent = useAiConsent();
  const [draft, setDraft] = useState("Help me name what the ledger can prove about WDBX.");
  const scores = scoreMessage(draft);
  const persona = personaFor(scores.alpha);
  const conversations = useConversations("persona", Boolean(user));
  const { current } = conversations;
  // A saved conversation keeps the persona it was held with, whatever the draft scores.
  const voice = PERSONA_IDS.find((id) => id === current.record?.variant) ?? persona;

  const chat = (
    <StreamChat
      key={`${voice}:${current.id}`}
      surface="persona"
      persona={voice}
      conversationId={current.id}
      history={current.record?.messages}
      onAudited={() => void conversations.refresh()}
      ready={Boolean(user) && consent.ready}
      maxLength={1600}
      hint="Persona chat uses the audited server path. Persona scoring above stays local."
      empty="No turns yet. Local scoring always works; the live model needs sign-in and consent."
      disabledReason={
        !user
          ? "Sign in to use the live model stream."
          : consent.ready
            ? undefined
            : "Accept the audit policy before the live model stream."
      }
    />
  );

  return (
    <>
      <PageHero
        title="A companion that says what it knows."
        lede="This browser companion illustrates persona routing and provides an optional configured server model-request path. It does not establish deployment acceptance for the separate Rust bot."
      >
        <HeroStatus status="partial" />
      </PageHero>
      <Section title="Watch Abi score the blend.">
        <PersonaRouter />
      </Section>
      <Section title="One conversation. Three voices.">
        <div className="flex flex-col gap-8">
          <AiConsentPanel consent={consent} busy={false} />
          <Field className="max-w-2xl">
            <FieldLabel htmlFor="persona-draft">Score the next prompt locally</FieldLabel>
            <Input
              id="persona-draft"
              aria-label="Draft prompt for persona scoring"
              aria-describedby="persona-route"
              value={draft}
              onChange={(event) => {
                const next = event.target.value.slice(0, 600);
                setDraft(next);
                // One conversation has one persona, so another route starts a new one.
                if (personaFor(scoreMessage(next).alpha) !== voice) conversations.startNew();
              }}
            />
            <FieldDescription id="persona-route">
              Local route: <span className="font-medium text-foreground">{persona}</span> (α=
              {scores.alpha.toFixed(2)}).{" "}
              {user ? "Signed in for the live stream." : "Sign in for the live model stream."}
            </FieldDescription>
          </Field>
          {staticSite ? (
            <ServerOnlyNotice feature="Live Abbey bot streaming" />
          ) : user ? (
            <ChatLayout
              history={<ConversationHistory conversations={conversations} variantName={cap} />}
            >
              {chat}
            </ChatLayout>
          ) : (
            chat
          )}
        </div>
      </Section>
      <PageClose
        primary={{ to: "/abbey", label: "Abbey product" }}
        secondary={[{ to: "/companion", label: "macOS companion" }]}
        next={[
          { to: "/demo", label: "Persona demo", body: "Watch Abi score α without a live model." },
        ]}
      />
    </>
  );
}
