import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectDocument } from "@/lib/studio/documents";
import { ProjectConversations } from "./project-conversations";
import { Field, StudioFrame } from "./studio-frame";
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
      <Field label="Name">
        {(ids) => (
          <Input
            {...ids}
            value={draft.title}
            maxLength={120}
            required
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        )}
      </Field>
      <Field label="Description">
        {(ids) => (
          <Textarea
            {...ids}
            value={draft.description}
            maxLength={2000}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        )}
      </Field>
      {saved ? (
        <div className="grid gap-4">
          <h3 className="text-sm font-medium text-foreground">Studio items</h3>
          {members?.length ? (
            <ul className="grid gap-1">
              {members.map((item) => (
                <li key={item.id} className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">
                  <span>{item.title ?? "Cannot be decrypted"}</span>{" "}
                  <span className="ml-1 text-xs text-muted-foreground">{item.kind}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing yet. Choose this project in an agent, interface, artifact or experiment.
            </p>
          )}
          <ProjectConversations key={saved.id} projectId={saved.id} />
        </div>
      ) : null}
    </StudioFrame>
  );
}
