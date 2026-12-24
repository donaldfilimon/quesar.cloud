import { useCallback, useEffect, useState } from "react";
import { InboxIcon } from "lucide-react";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <div className="flex flex-col gap-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {rows === null && !error ? <LoadingRows label="Loading inquiries…" /> : null}
      {rows?.length === 0 ? (
        <EmptyNote icon={InboxIcon} title="No inquiries on this page." />
      ) : null}
      {rows && rows.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {rows.map((row) => (
            <li key={row.id}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2>{row.name}</h2>
                  </CardTitle>
                  <CardAction className="text-sm text-muted-foreground">
                    {when(row.createdAt)}
                  </CardAction>
                  <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a className="break-all text-link" href={`mailto:${row.email}`}>
                      {row.email}
                    </a>
                    {row.company ? <span>{row.company}</span> : null}
                    {row.projectType ? <Badge variant="secondary">{row.projectType}</Badge> : null}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <p className="max-w-[72ch] break-words whitespace-pre-wrap">{row.message}</p>
                  {row.userId ? (
                    <p className="font-mono text-xs break-all text-muted-foreground">
                      signed in as {row.userId}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => load(page - 1)}>
          Newer
        </Button>
        <span className="text-sm text-muted-foreground tabular-nums">Page {page}</span>
        <Button variant="outline" size="sm" disabled={!hasMore} onClick={() => load(page + 1)}>
          Older
        </Button>
      </div>
    </div>
  );
}
