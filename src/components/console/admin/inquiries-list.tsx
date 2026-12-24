import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { adminInquiries, type InquiryRow } from "@/lib/console";
import { unexpected, when } from "../format";

/** Contact inquiries, newest first, 25 per page (mlai `inquiries` GET). */
export function InquiriesList() {
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<InquiryRow[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  const fetchPage = useCallback(
    (target: number) =>
      adminInquiries({ data: { page: target } }).then(
        (result) => {
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setRows(result.inquiries);
          setHasMore(result.hasMore);
          setPage(result.page);
        },
        (cause: unknown) => {
          setError(unexpected("Inquiries could not be loaded right now.", cause));
        },
      ),
    [],
  );

  const load = (target: number) => {
    setError("");
    void fetchPage(target);
  };

  useEffect(() => {
    void fetchPage(1);
  }, [fetchPage]);

  return (
    <div className="grid gap-4">
      {error ? (
        <p role="alert" className="text-sm text-warning">
          {error}
        </p>
      ) : null}
      {rows === null && !error ? (
        <p className="text-sm text-muted-foreground">Loading inquiries…</p>
      ) : null}
      {rows?.length === 0 ? (
        <p className="text-sm text-muted-foreground">No inquiries on this page.</p>
      ) : null}
      {rows && rows.length > 0 ? (
        <ul className="grid gap-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-lg bg-card p-4 ring-1 ring-border">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-foreground">
                  {row.name}{" "}
                  <a className="text-link" href={`mailto:${row.email}`}>
                    {row.email}
                  </a>
                </p>
                <p className="text-xs text-muted-foreground">{when(row.createdAt)}</p>
              </div>
              {row.company || row.projectType ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {[row.company, row.projectType].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                {row.message}
              </p>
              {row.userId ? (
                <p className="mt-2 font-mono text-xs text-muted-foreground">
                  signed in as {row.userId}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => load(page - 1)}>
          Newer
        </Button>
        <span className="font-mono text-xs text-muted-foreground">page {page}</span>
        <Button variant="outline" size="sm" disabled={!hasMore} onClick={() => load(page + 1)}>
          Older
        </Button>
      </div>
    </div>
  );
}
