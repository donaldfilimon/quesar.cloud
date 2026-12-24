import { ErrorNote, LoadingRows } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Button } from "@/components/ui/button";
import type { SessionRow } from "@/lib/auth/client";

export type { SessionRow };

export type SessionsState =
  | { kind: "loading" }
  /** The server lists sessions only for a sign-in less than a day old. */
  | { kind: "stale" }
  | { kind: "error"; message: string }
  | { kind: "ready"; sessions: SessionRow[] };

function when(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "unknown" : date.toLocaleString();
}

export function SessionsCard({
  state,
  busy,
  onRevoke,
  onRevokeOthers,
  onSignOutEverywhere,
}: {
  state: SessionsState;
  busy: boolean;
  onRevoke: (id: string) => void;
  onRevokeOthers: () => void;
  onSignOutEverywhere: () => void;
}) {
  const others = state.kind === "ready" ? state.sessions.filter((s) => !s.current) : [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Active sessions</h2>
        </CardTitle>
        <CardDescription>
          Revoked sessions are refused on the next server session check. An already-open page may
          need a refresh.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state.kind === "loading" ? <LoadingRows label="Loading sessions…" rows={2} /> : null}
        {state.kind === "stale" ? (
          <p className="text-muted-foreground">
            This sign-in is more than a day old. Sign out and sign in again to manage sessions.
          </p>
        ) : null}
        {state.kind === "error" ? <ErrorNote>{state.message}</ErrorNote> : null}
        {state.kind === "ready" ? (
          <ul className="divide-y border-y">
            {state.sessions.map((session) => (
              <li key={session.id}>
                <Item className="flex-nowrap px-0">
                  <ItemContent className="min-w-0">
                    <ItemTitle title={session.userAgent ?? undefined}>
                      {session.userAgent || "Unknown device"}
                    </ItemTitle>
                    <ItemDescription className="line-clamp-none">
                      Signed in {when(session.createdAt)}, expires {when(session.expiresAt)}
                      {session.ipAddress ? `, from ${session.ipAddress}` : ""}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className="shrink-0">
                    {session.current ? (
                      <Badge variant="outline" className="text-success">
                        This device
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => onRevoke(session.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </ItemActions>
                </Item>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
      <CardFooter className="flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || (state.kind === "ready" && others.length === 0)}
          onClick={onRevokeOthers}
        >
          Sign out other sessions
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onSignOutEverywhere}>
          Sign out everywhere
        </Button>
      </CardFooter>
    </Card>
  );
}
