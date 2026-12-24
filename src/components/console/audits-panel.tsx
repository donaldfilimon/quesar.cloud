import { DownloadIcon, EyeIcon, FileLockIcon, Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Confirm } from "@/components/app/confirm";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  deleteMyAudit,
  listMyAudits,
  readMyAudit,
  type AuditRecord,
  type AuditSummary,
} from "@/lib/console";
import { AuditView } from "./audit-view";
import { day, downloadAudit, unexpected, when } from "./format";

/** Your own live conversation audits: list, open (decrypt), export, delete. Every access is logged. */
export function AuditsPanel() {
  const [audits, setAudits] = useState<AuditSummary[] | null>(null);
  const [selected, setSelected] = useState<AuditRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  const fetchAudits = useCallback(
    () =>
      listMyAudits().then(
        (rows) => {
          setAudits(rows);
        },
        (cause: unknown) => {
          setError(unexpected("Your audit history could not be loaded right now.", cause));
        },
      ),
    [],
  );

  const refresh = useCallback(async () => {
    setError("");
    await fetchAudits();
  }, [fetchAudits]);

  useEffect(() => {
    void fetchAudits();
  }, [fetchAudits]);

  async function open(id: string, download = false) {
    setBusy(true);
    setError("");
    try {
      const result = await readMyAudit({ data: { id, download } });
      if (!result.ok) {
        setError(result.message);
        if (result.reason === "not_found") await refresh();
        return;
      }
      if (download) downloadAudit(result.audit);
      else setSelected(result.audit);
    } catch (cause) {
      setError(
        unexpected(
          "That audit record could not be opened right now. Try again in a moment.",
          cause,
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await deleteMyAudit({ data: { id } });
      if (!result.ok) setError(result.message);
      else toast.success("Audit deleted.");
      if (selected?.id === id) setSelected(null);
      await refresh();
    } catch (cause) {
      setError(
        unexpected(
          "That audit record could not be deleted right now. Try again in a moment.",
          cause,
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h2 className="text-lg">Your encrypted audits</h2>
        <p className="text-muted-foreground">
          Read, export or delete your live conversation records. Each is sealed with AES-256-GCM and
          expires one year after it was written. Listing, reading, exporting and deleting are all
          recorded in the access log.
        </p>
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {audits === null && !error ? <LoadingRows label="Loading your audits…" /> : null}
      {audits?.length === 0 ? (
        <EmptyNote icon={FileLockIcon} title="No durable conversations yet.">
          A chat reply creates one.
        </EmptyNote>
      ) : null}
      {audits && audits.length > 0 ? (
        <Table aria-label="Your audits">
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Stored</TableHead>
              <TableHead className="hidden sm:table-cell">Expires</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {audits.map((audit) => (
              <TableRow key={audit.id}>
                <TableCell className="font-medium whitespace-normal">
                  {audit.provider} / {audit.model}
                </TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">
                  {when(audit.createdAt)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {day(audit.expiresAt)}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="View audit"
                      disabled={busy}
                      onClick={() => void open(audit.id)}
                    >
                      <EyeIcon aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Export audit"
                      disabled={busy}
                      onClick={() => void open(audit.id, true)}
                    >
                      <DownloadIcon aria-hidden />
                    </Button>
                    <Confirm
                      title="Delete this audit now?"
                      description="The live encrypted record is removed from your account and the deletion is logged. This site cannot restore it."
                      onConfirm={() => void remove(audit.id)}
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete audit"
                        disabled={busy}
                      >
                        <Trash2Icon aria-hidden />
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
