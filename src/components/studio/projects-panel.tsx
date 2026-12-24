import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectDocument } from "@/lib/studio/documents";
import { ProjectConversations } from "./project-conversations";
import { StudioField, StudioFrame } from "./studio-frame";
import { useStudioEditor, type StudioIndex } from "./use-studio";

const BLANK: ProjectDocument = { title: "", description: "" };

export function ProjectsPanel({ index }: { index: StudioIndex }) {
  const editor = useStudioEditor("project", BLANK, index);
  const { saved, draft, setDraft } = editor;
  const members = saved ? index.items?.filter((item) => item.projectId === saved.id) : [];
  return (
    <StudioFrame
      noun="project"
      empty="None yet. A project groups agents, interfaces, artifacts and experiments."
      index={index}
      editor={editor}
    >
      <StudioField label="Name">
        {(ids) => (
          <Input
            {...ids}
            value={draft.title}
            maxLength={120}
            required
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        )}
      </StudioField>
      <StudioField label="Description">
        {(ids) => (
          <Textarea
            {...ids}
            value={draft.description}
            maxLength={2000}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        )}
      </StudioField>
      {saved ? (
        <div className="flex flex-col gap-8 border-t pt-6">
          <section aria-label="Studio items" className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Studio items</h3>
            {members?.length ? (
              <ItemGroup className="gap-2">
                {members.map((item) => (
                  <Item key={item.id} role="listitem" size="xs" variant="outline">
                    <ItemContent>
                      <ItemTitle>{item.title ?? "Cannot be decrypted"}</ItemTitle>
                    </ItemContent>
                    <ItemActions>
                      <Badge variant="secondary">{item.kind}</Badge>
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nothing yet. Choose this project in an agent, interface, artifact or experiment.
              </p>
            )}
          </section>
          <ProjectConversations key={saved.id} projectId={saved.id} />
        </div>
      ) : null}
    </StudioFrame>
  );
}
