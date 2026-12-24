import { StreamChat } from "@/components/ai-elements/stream-chat";
import { AiConsentPanel } from "@/components/console/ai-consent-panel";
import { ConversationHistory } from "@/components/console/conversation-history";
import { useAiConsent } from "@/components/console/use-ai-consent";
import { useConversations } from "@/components/console/use-conversations";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AGENT_TOOLS, AGENT_TOOL_IDS } from "@/lib/studio/registry";
import type { AgentDocument } from "@/lib/studio/documents";
import { Field, StudioFrame } from "./studio-frame";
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
    <div className="grid gap-10">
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
        <Field label="Name">
          {(ids) => (
            <Input
              {...ids}
              value={draft.title}
              maxLength={80}
              required
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          )}
        </Field>
        <Field label="Purpose" hint="For your own reference. It is not sent to the model.">
          {(ids) => (
            <Input
              {...ids}
              value={draft.description}
              maxLength={300}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
          )}
        </Field>
        <Field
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
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm text-muted-foreground">Tools</legend>
          {AGENT_TOOL_IDS.map((tool) => (
            <label key={tool} className="flex items-center gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={draft.tools.includes(tool)}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    tools: event.target.checked
                      ? [...draft.tools, tool]
                      : draft.tools.filter((granted) => granted !== tool),
                  })
                }
              />
              {AGENT_TOOLS[tool]}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">
            An agent cannot read your conversations, notes, artifacts or connected accounts.
          </p>
        </fieldset>
      </StudioFrame>
      {saved ? (
        <section aria-label={`Chat with ${saved.content.title}`} className="grid gap-4">
          <h2 className="text-lg text-foreground">Chat with {saved.content.title}</h2>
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
