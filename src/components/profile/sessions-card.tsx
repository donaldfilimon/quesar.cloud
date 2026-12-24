import { Surface } from "@/components/site";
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
    <Surface>
      <p className="text-xs text-muted-foreground">Active sessions</p>
      {state.kind === "loading" ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading sessions…</p>
      ) : null}
      {state.kind === "stale" ? (
        <p className="mt-3 text-sm text-muted-foreground">
          This sign-in is more than a day old. Sign out and sign in again to manage sessions.
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p className="mt-3 text-sm text-warning" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.kind === "ready" ? (
        <ul className="mt-3 grid gap-3">
          {state.sessions.map((session) => {
            return (
              <li
                key={session.id}
                className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="truncate text-foreground" title={session.userAgent ?? undefined}>
                    {session.userAgent || "Unknown device"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {session.ipAddress ? `${session.ipAddress} · ` : ""}
                    signed in {when(session.createdAt)} · expires {when(session.expiresAt)}
                  </p>
                </div>
                {session.current ? (
                  <span className="text-xs text-success">This device</span>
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
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="mt-4 text-xs text-muted-foreground">
        Revoked sessions are refused on the next server session check. An already-open page may need
        a refresh.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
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
      </div>
    </Surface>
  );
}
