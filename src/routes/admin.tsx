import { createFileRoute } from "@/framework/router";
import { AdminPanels } from "@/components/console/admin/admin-panels";
import { AppFrame } from "@/components/app/app-frame";
import { RequireSession } from "@/lib/auth/gates";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Quesar" },
      { name: "robots", content: "noindex" },
      {
        name: "description",
        content:
          "Reason-logged conversation audit review, telemetry summary and contact inquiries for administrators.",
      },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  return (
    <RequireSession feature="Admin review">
      {() => (
        <AppFrame
          title="Administrator review."
          lede="Conversation audits across accounts, anonymous usage counts and contact inquiries. Every audit list, read and delete requires a reason and is written to the access log."
        >
          <AdminPanels />
        </AppFrame>
      )}
    </RequireSession>
  );
}
