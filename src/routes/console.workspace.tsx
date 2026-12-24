import { createFileRoute } from "@/framework/router";
import { WorkspaceApp } from "@/components/apps/workspace-app";
import { WorkspaceSources } from "@/components/workspace/workspace-sources";
import { AppFrame } from "@/components/app/app-frame";
import { RequireSession } from "@/lib/auth/gates";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/console/workspace")({
  head: () => {
    const head = pageHead(
      "Console workspace — Quesar",
      "Signed-in document workspace. Documents stay in this browser; Google Drive and SharePoint connect read-only.",
    );
    return { meta: [...head.meta, { name: "robots", content: "noindex" }] };
  },
  component: ConsoleWorkspacePage,
});

function ConsoleWorkspacePage() {
  return (
    <RequireSession feature="The console workspace">
      {(user) => (
        <AppFrame
          wide
          title={`Documents for ${user.displayName ?? user.primaryEmail ?? "operator"}`}
          lede="Signed in. Documents in this panel stay in the browser. Architecture field notes live in the console and are scoped to your account."
        >
          <div className="flex flex-col gap-14">
            <WorkspaceApp />
            <WorkspaceSources />
          </div>
        </AppFrame>
      )}
    </RequireSession>
  );
}
