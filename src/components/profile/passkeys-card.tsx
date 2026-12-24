import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRoundIcon } from "lucide-react";
import { Confirm } from "@/components/app/confirm";
import { ErrorNote, LoadingRows } from "@/components/app/states";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Button } from "@/components/ui/button";
import { authClient, type PasskeyRow } from "@/lib/auth/client";

type PasskeysState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; passkeys: PasskeyRow[] };

function when(value: string | null): string {
  if (!value) return "unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "unknown" : date.toLocaleDateString();
}

/** Register, list and remove passkeys (WebAuthn) for the signed-in account. */
export function PasskeysCard() {
  const [state, setState] = useState<PasskeysState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  const load = useCallback(
    () =>
      authClient.passkey.listUserPasskeys().then(({ data, error }) => {
        if (error)
          setState({
            kind: "error",
            message: "Passkeys could not be loaded. Try again in a moment.",
          });
        else setState({ kind: "ready", passkeys: data });
      }),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    setBusy(true);
    try {
      const result = await authClient.passkey.addPasskey({ name: "Quesar passkey" });
      if (result.error) toast.error(result.error.message);
      else toast.success("Passkey added. You can sign in with it next time.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      const { error } = await authClient.passkey.deletePasskey({ id });
      if (error) toast.error(error.message);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Passkeys</h2>
        </CardTitle>
        <CardDescription>
          Sign in with Face ID, Touch ID, Windows Hello or a security key instead of a password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state.kind === "loading" ? <LoadingRows label="Loading passkeys…" rows={1} /> : null}
        {state.kind === "error" ? <ErrorNote>{state.message}</ErrorNote> : null}
        {state.kind === "ready" ? (
          state.passkeys.length === 0 ? (
            <p className="text-muted-foreground">No passkeys yet.</p>
          ) : (
            <ul className="divide-y border-y">
              {state.passkeys.map((key) => (
                <li key={key.id}>
                  <Item className="px-0">
                    <ItemMedia variant="icon">
                      <KeyRoundIcon aria-hidden="true" />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{key.name || "Passkey"}</ItemTitle>
                      <ItemDescription>
                        Added {when(key.createdAt)}
                        {key.backedUp ? ", synced" : ""}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Confirm
                        title="Remove this passkey?"
                        description="It can no longer sign in to this account. The device may keep its own copy until you delete it there."
                        action="Remove passkey"
                        onConfirm={() => void remove(key.id)}
                      >
                        <Button type="button" variant="outline" size="sm" disabled={busy}>
                          Remove
                        </Button>
                      </Confirm>
                    </ItemActions>
                  </Item>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={() => void add()}>
          Add a passkey
        </Button>
      </CardFooter>
    </Card>
  );
}
