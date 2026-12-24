import { Link } from "@/framework/router";
import { useEffect, useState } from "react";
import { ErrorNote, LoadingRows } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAdminStatus, type AdminStatus } from "@/lib/console";
import { unexpected } from "../format";
import { AuditReview } from "./audit-review";
import { InquiriesList } from "./inquiries-list";
import { TelemetrySummaryPanel } from "./telemetry-summary";

const REFUSAL: Record<Extract<AdminStatus, { admin: false }>["reason"], string> = {
  no_allowlist:
    "No administrators are configured in this environment (ADMIN_EMAILS is empty), so nobody can open /admin.",
  not_admin:
    "This account is not an administrator. Email/password sign-up sends no verification mail, so an allowlisted address alone proves nothing.",
};

/** Admin gate: shows the panels only when the server says this user is an admin. */
export function AdminPanels() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getAdminStatus().then(setStatus, (cause) =>
      setError(unexpected("Administrator access could not be checked right now.", cause)),
    );
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!status) return <LoadingRows label="Checking administrator access…" rows={2} />;

  if (!status.admin) {
    return (
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>Not an admin</h2>
          </CardTitle>
          <CardDescription>{REFUSAL[status.reason]}</CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground">
          Administrator access needs both: an email on the{" "}
          <code className="font-mono text-xs">ADMIN_EMAILS</code> allowlist, and a linked Google or
          Apple account. Every admin read and delete is reason-logged.
        </CardContent>
        <CardFooter>
          <Button asChild variant="outline">
            <Link to="/console">Back to the console</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Tabs defaultValue="audits" className="gap-6">
      <TabsList aria-label="Admin sections" className="max-w-full">
        <TabsTrigger value="audits">Audit review</TabsTrigger>
        <TabsTrigger value="telemetry">Telemetry</TabsTrigger>
        <TabsTrigger value="inquiries">Inquiries</TabsTrigger>
      </TabsList>
      <TabsContent value="audits">
        <AuditReview />
      </TabsContent>
      <TabsContent value="telemetry">
        <TelemetrySummaryPanel />
      </TabsContent>
      <TabsContent value="inquiries">
        <InquiriesList />
      </TabsContent>
    </Tabs>
  );
}
