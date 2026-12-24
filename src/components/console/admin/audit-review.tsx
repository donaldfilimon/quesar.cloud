import { useState } from "react";
import { FileLockIcon } from "lucide-react";
import { toast } from "sonner";
import { Confirm } from "@/components/app/confirm";
import { EmptyNote, ErrorNote } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  adminAudits,
  adminDeleteAuditFn,
  adminReadAuditFn,
  type AuditRecord,
  type AuditSummary,
} from "@/lib/console";
import { AuditView } from "../audit-view";
import { day, unexpected, when } from "../format";

const REASON_MIN = 8;
const REASON_MAX = 200;

/** Cross-user audit review. Every list, read and delete carries a reason and is logged as `admin`. */
export function AuditReview() {
  const [reason, setReason] = useState("");
  const [userId, setUserId] = useState("");
  const [audits, setAudits] = useState<AuditSummary[] | null>(null);
  const [selected, setSelected] = useState<AuditRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trimmed = reason.trim();
  const reasonOk = trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX;

  async function run<T>(task: () => Promise<T>, fallback: string): Promise<T | undefined> {
    setBusy(true);
    setError("");
    try {
      return await task();
    } catch (cause) {
      setError(unexpected(fallback, cause));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    const result = await run(
      () => adminAudits({ data: { reason: trimmed, userId: userId.trim() || undefined } }),
      "The audit inventory could not be loaded right now.",
    );
    if (!result) return;
    if (!result.ok) {
      setAudits(null);
      setError(result.message);
    } else setAudits(result.audits);
  }

  async function read(id: string) {
    const result = await run(
      () => adminReadAuditFn({ data: { id, reason: trimmed } }),
      "That audit could not be opened.",
    );
    if (!result) return;
    if (!result.ok) setError(result.message);
    else setSelected(result.audit);
  }

  async function remove(id: string) {
    const result = await run(
      () => adminDeleteAuditFn({ data: { id, reason: trimmed } }),
      "That audit could not be deleted.",
    );
    if (!result) return;
    if (!result.ok) setError(result.message);
    else {
      toast.success("Audit deleted and logged.");
      if (selected?.id === id) setSelected(null);
      setAudits((rows) => rows?.filter((row) => row.id !== id) ?? null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Open the inventory</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="admin-reason">Reason for this access</FieldLabel>
              <Textarea
                id="admin-reason"
                rows={2}
                maxLength={REASON_MAX}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={`Why you are reviewing these records (${REASON_MIN}–${REASON_MAX} characters). Logged with every action.`}
              />
              <FieldDescription className="tabular-nums">
                {trimmed.length}/{REASON_MAX}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="admin-user">User id (optional)</FieldLabel>
              <Input
                id="admin-user"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="Filter to one account's audits"
              />
            </Field>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end">
          <Button onClick={() => void load()} disabled={busy || !reasonOk}>
            {busy ? <Spinner data-icon="inline-start" /> : null}
            Load reason-logged inventory
          </Button>
        </CardFooter>
      </Card>

      {audits?.length === 0 ? (
        <EmptyNote icon={FileLockIcon} title="No live audits match." />
      ) : null}
      {audits && audits.length > 0 ? (
        <Table aria-label="Audits">
          <TableHeader>
            <TableRow>
              <TableHead>User id</TableHead>
              <TableHead className="hidden md:table-cell">Model</TableHead>
              <TableHead className="hidden md:table-cell">Stored</TableHead>
              <TableHead className="hidden md:table-cell">Expires</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {audits.map((audit) => (
              <TableRow key={audit.id}>
                <TableCell className="whitespace-normal">
                  <span className="font-mono text-xs break-all">{audit.userId}</span>
                  <span className="block text-xs text-muted-foreground md:hidden">
                    {audit.model}, {when(audit.createdAt)}, expires {day(audit.expiresAt)}
                  </span>
                </TableCell>
                <TableCell className="hidden md:table-cell">{audit.model}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {when(audit.createdAt)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {day(audit.expiresAt)}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !reasonOk}
                      onClick={() => void read(audit.id)}
                    >
                      Read
                    </Button>
                    <Confirm
                      title="Delete this user's audit now?"
                      description="The deletion and your reason are logged."
                      onConfirm={() => void remove(audit.id)}
                    >
                      <Button variant="ghost" size="sm" disabled={busy || !reasonOk}>
                        Delete
                      </Button>
                    </Confirm>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      <AuditView audit={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
