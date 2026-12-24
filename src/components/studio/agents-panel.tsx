import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { ConversationHistory } from "@/components/console/conversation-history";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { useConversations } from "@/components/console/use-conversations";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AGENT_TOOLS, AGENT_TOOL_IDS } from "@/lib/studio/registry";
import type { AgentDocument } from "@/lib/studio/documents";
import { CheckboxList } from "./checkbox-list";
import { StudioField, StudioFrame } from "./studio-frame";
import { useStudioEditor, type StudioIndex } from "./use-studio";

const BLANK: AgentDocument = { title: "", description: "", instructions: "", tools: [] };

export function AgentsPanel({ index }: { index: StudioIndex }) {
  const editor = useStudioEditor("agent", BLANK, index);
  const consent = useAiConsent();
  const conversations = useConversations("agent");
  const { current } = conversations;
  const { saved, draft, setDraft, dirty } = editor;
  const agentName = (id: string) =>
    index.items?.find((item) => item.id === id)?.title ?? "Deleted agent";
  // A conversation belongs to the agent it was held with.
  const record = current.record?.variant === saved?.id ? current.record : null;
  const chatKey = `${saved?.id}:${current.id}`;

  return (
    <div className="flex flex-col gap-10">
      <StudioFrame
        noun="agent"
        empty="None yet. An agent is a name and instructions; it starts with no tools."
        index={index}
        editor={{
          ...editor,
          open: (id) => {
            conversations.startNew();
            return editor.open(id);
          },
        }}
        aside={
          <ConversationHistory
            conversations={conversations}
            variantName={agentName}
            onOpen={({ variant }) => {
              if (variant && variant !== saved?.id) void editor.open(variant);
            }}
          />
        }
      >
        <StudioField label="Name">
          {(ids) => (
            <Input
              {...ids}
              value={draft.title}
              maxLength={80}
              required
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          )}
        </StudioField>
        <StudioField label="Purpose" hint="For your own reference. It is not sent to the model.">
          {(ids) => (
            <Input
              {...ids}
              value={draft.description}
              maxLength={300}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
          )}
        </StudioField>
        <StudioField
          label="Instructions"
          hint="Sent to the model provider with each message, and kept in the sealed audit."
        >
          {(ids) => (
            <Textarea
              {...ids}
              className="min-h-40"
              value={draft.instructions}
              maxLength={4000}
              required
              onChange={(event) => setDraft({ ...draft, instructions: event.target.value })}
            />
          )}
        </StudioField>
        <CheckboxList
          legend="Tools"
          hint="An agent cannot read your conversations, notes, artifacts or connected accounts."
          options={AGENT_TOOL_IDS.map((id) => ({ id, label: AGENT_TOOLS[id] }))}
          chosen={draft.tools}
          onChange={(next) =>
            setDraft({ ...draft, tools: AGENT_TOOL_IDS.filter((id) => next.includes(id)) })
          }
        />
      </StudioFrame>
      {saved ? (
        <section
          aria-label={`Chat with ${saved.content.title}`}
          className="flex flex-col gap-5 border-t pt-8"
        >
          <h2 className="font-heading text-lg font-medium">Chat with {saved.content.title}</h2>
          <AiConsentPanel consent={consent} busy={false} />
          <StreamChat
            key={chatKey}
            surface="agent"
            agentId={saved.id}
            conversationId={current.id}
            history={record?.messages}
            ready={consent.ready && !dirty}
            disabledReason={
              dirty
                ? "Save the agent to chat with this version."
                : "Accept the current conversation audit policy before chatting."
            }
            maxLength={16_000}
            placeholder={`Message ${saved.content.title}`}
            empty="No turns yet."
            onAudited={() => void conversations.refresh()}
          />
        </section>
      ) : null}
    </div>
  );
}
