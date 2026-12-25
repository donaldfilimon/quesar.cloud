import {
  BrainIcon,
  ClockIcon,
  CodeXmlIcon,
  CpuIcon,
  DownloadIcon,
  FileSearchIcon,
  FolderIcon,
  GlobeIcon,
  HandIcon,
  LayoutGridIcon,
  LinkIcon,
  MessagesSquareIcon,
  NetworkIcon,
  ShapesIcon,
  SquarePenIcon,
  SquareTerminalIcon,
  SunIcon,
  UsersIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react";
import type { PaneId } from "@/lib/abbey-app/places";

const icons: Record<PaneId, LucideIcon> = {
  today: SunIcon,
  chat: SquarePenIcon,
  web: GlobeIcon,
  canvas: WorkflowIcon,
  code: CodeXmlIcon,
  chats: MessagesSquareIcon,
  projects: FolderIcon,
  studio: ShapesIcon,
  memory: BrainIcon,
  links: LinkIcon,
  personas: UsersIcon,
  agents: SquareTerminalIcon,
  automations: ClockIcon,
  research: FileSearchIcon,
  models: CpuIcon,
  compute: NetworkIcon,
  privacy: HandIcon,
  features: LayoutGridIcon,
  beta: DownloadIcon,
};

export function PlaceIcon({ id }: { id: PaneId }) {
  const Icon = icons[id];
  return <Icon />;
}
