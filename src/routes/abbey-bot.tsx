import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { useState } from "react";
import { createFileRoute } from "@/framework/router";
import { PersonaRouter } from "@/components/apps/persona-router";
import { scoreMessage } from "@/components/apps/persona-score";
import { PageClose, PageHero, Section } from "@/components/site";
import { StatusBadge } from "@/components/site/status-badge";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import type { PersonaId } from "@/lib/chat-surfaces";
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

function AbbeyBotPage() {
  const { user } = useCurrentUserState();
  const consent = useAiConsent();
  const [draft, setDraft] = useState("Help me name what the ledger can prove about WDBX.");
  const scores = scoreMessage(draft);
  const persona: PersonaId = scores.alpha > 0.55 ? "abbey" : scores.alpha < 0.35 ? "aviva" : "abi";

  return (
    <>
      <PageHero
        eyebrow="Abbey bot"
        title="A companion that says what it knows."
        lede="This browser companion illustrates persona routing and provides an optional configured server model-request path. It does not establish deployment acceptance for the separate Rust bot."
      >
        <div className="mt-6">
          <StatusBadge status="partial" />
        </div>
      </PageHero>
      <Section eyebrow="Router" title="Watch Abi score the blend.">
        <PersonaRouter />
      </Section>
      <Section eyebrow="Thread" title="One conversation. Three voices.">
        <AiConsentPanel consent={consent} busy={false} />
        <div className="surface mt-4 p-5">
          <label className="grid gap-2 text-sm">
            <span className="text-fg-muted">Score the next prompt locally</span>
            <input
              aria-label="Draft prompt for persona scoring"
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, 600))}
              className="h-11 rounded-md bg-bg px-3 text-sm shadow-border outline-none"
            />
          </label>
          <p className="mt-3 text-xs text-fg-subtle">
            Local route: <span className="font-medium text-fg">{persona}</span> (α=
            {scores.alpha.toFixed(2)}).{" "}
            {user ? "Signed in for the live stream." : "Sign in for the live model stream."}
          </p>
          {staticSite ? (
            <div className="mt-4">
              <ServerOnlyNotice feature="Live Abbey bot streaming" />
            </div>
          ) : (
            <div className="mt-4">
              <StreamChat
                key={persona}
                surface="persona"
                persona={persona}
                ready={Boolean(user) && consent.ready}
                maxLength={1600}
                hint="Streaming persona chat uses the audited server path. Persona scoring above stays local."
                empty="No turns yet. Local scoring always works; the live model needs sign-in and consent."
                disabledReason={
                  !user
                    ? "Sign in to use the live model stream."
                    : consent.ready
                      ? undefined
                      : "Accept the audit policy before the live model stream."
                }
              />
            </div>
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
