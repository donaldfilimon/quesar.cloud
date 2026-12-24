import { createFileRoute, Outlet, useChildMatches, useNavigate } from "@/framework/router";
import { AppFrame } from "@/components/app/app-frame";
import { AdminLink } from "@/components/console/admin-link";
import { AuditsPanel } from "@/components/console/audits-panel";
import { ChatPanel } from "@/components/console/chat-panel";
import { NotesPanel } from "@/components/console/notes-panel";
import { UsagePanel } from "@/components/console/usage-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequireSession } from "@/lib/auth/gates";
import { isArchitectureNodeId } from "@/lib/architecture-node-ids";

const TABS = ["notes", "chat", "audits", "usage"] as const;
type ConsoleTab = (typeof TABS)[number];

function parseNode(value: unknown) {
  return isArchitectureNodeId(value) ? value : undefined;
}

function parseTab(value: unknown): ConsoleTab | undefined {
  return typeof value === "string" && (TABS as readonly string[]).includes(value)
    ? (value as ConsoleTab)
    : undefined;
}

type ConsoleSearch = { node?: string; tab?: ConsoleTab };

export const Route = createFileRoute("/console")({
  validateSearch: (search: Record<string, unknown>): ConsoleSearch => {
    const node = parseNode(search.node);
    const tab = parseTab(search.tab);
    // Explicit keys: the root route's raw search is merged in, so omitting one
    // would let an unknown value through.
    return { node, tab: tab && tab !== "notes" ? tab : undefined };
  },
  head: () => ({
    meta: [
      { title: "Console — Quesar" },
      {
        name: "description",
        content:
          "Private field notes, audited model chat and your encrypted conversation audits, scoped to your account.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConsolePage,
});

function ConsolePage() {
  // `/console/workspace` is a child route: render it instead of the tabs.
  const children = useChildMatches();
  if (children.length > 0) return <Outlet />;
  return <ConsoleTabs />;
}

function ConsoleTabs() {
  const { node, tab = "notes" } = Route.useSearch();
  const navigate = useNavigate({ from: "/console" });
  const selectTab = (next: ConsoleTab) =>
    void navigate({ search: (prev) => ({ ...prev, tab: next === "notes" ? undefined : next }) });
  return (
    <RequireSession feature="The console">
      {(user) => (
        <AppFrame
          wide
          title={`Console for ${user.displayName ?? user.primaryEmail ?? "operator"}.`}
          lede="Field notes, audited model chat and your encrypted conversation audits, all scoped to your account server-side. This is not Abbey memory and not a hosted WDBX store."
          actions={<AdminLink />}
        >
          <Tabs
            value={tab}
            onValueChange={(value) => selectTab(parseTab(value) ?? "notes")}
            className="gap-6"
          >
            <TabsList aria-label="Console sections" className="max-w-full">
              <TabsTrigger value="notes">Notes</TabsTrigger>
              <TabsTrigger value="chat">Chat</TabsTrigger>
              <TabsTrigger value="audits">My audits</TabsTrigger>
              <TabsTrigger value="usage">Usage</TabsTrigger>
            </TabsList>
            <TabsContent value="notes">
              <NotesPanel initialNode={node} />
            </TabsContent>
            <TabsContent value="chat">
              <ChatPanel onOpenAudits={() => selectTab("audits")} />
            </TabsContent>
            <TabsContent value="audits">
              <AuditsPanel />
            </TabsContent>
            <TabsContent value="usage">
              <UsagePanel />
            </TabsContent>
          </Tabs>
        </AppFrame>
      )}
    </RequireSession>
  );
}
