import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AgentsPanel } from "./agents-panel";
import { ApiKeysPanel } from "./api-keys-panel";
import { ArtifactsPanel } from "./artifacts-panel";
import { InterfacesPanel } from "./interfaces-panel";
import { LabPanel } from "./lab-panel";
import { ProjectsPanel } from "./projects-panel";
import { STUDIO_TABS, type StudioTab } from "./tabs";
import { useStudioIndex } from "./use-studio";

const PANELS = {
  agents: AgentsPanel,
  interfaces: InterfacesPanel,
  artifacts: ArtifactsPanel,
  projects: ProjectsPanel,
  lab: LabPanel,
  api: ApiKeysPanel,
};

export function StudioTabs({ tab, onTab }: { tab: StudioTab; onTab: (tab: StudioTab) => void }) {
  const index = useStudioIndex();
  return (
    <Tabs value={tab} onValueChange={(value) => onTab(value as StudioTab)}>
      <TabsList aria-label="Studio sections" className="mb-8 px-0">
        {STUDIO_TABS.map((id) => (
          <TabsTrigger key={id} value={id} className="capitalize">
            {id === "api" ? "API keys" : id}
          </TabsTrigger>
        ))}
      </TabsList>
      {STUDIO_TABS.map((id) => {
        const Panel = PANELS[id];
        return (
          // Kept mounted, so changing tabs does not lose an unsaved draft.
          <TabsContent key={id} value={id} forceMount className="data-[state=inactive]:hidden">
            <Panel index={index} />
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
