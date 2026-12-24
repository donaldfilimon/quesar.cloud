import { useCallback, useEffect, useState } from "react";
import { unexpected, when } from "@/components/console/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { staticSite } from "@/lib/static-site";
import { createApiKey, listApiKeys, revokeApiKey, type ApiKeySummary } from "@/lib/studio";
import { Field, nativeSelect } from "./studio-frame";

const DAYS = [30, 90, 365] as const;

/** Read-only keys for the owner's artifacts. A new key is on screen once and never stored. */
export function ApiKeysPanel() {
  const [keys, setKeys] = useState<ApiKeySummary[] | null>(null);
  const [name, setName] = useState("");
  const [days, setDays] = useState<(typeof DAYS)[number]>(90);
  const [fresh, setFresh] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (staticSite) return;
    try {
      setKeys(await listApiKeys());
    } catch (cause) {
      setError(unexpected("Your API keys could not be loaded right now.", cause));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request settles
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (cause) {
      setError(unexpected("That did not go through. Try again in a moment.", cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-3xl gap-8">
      <p className="text-muted-foreground">
        A key can read your artifacts and nothing else. It cannot read conversations, agents or
        notes, and it cannot change anything.
      </p>
      <form
        className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const result = await createApiKey({ data: { name, days } });
            if (!result.ok) return setError(result.message);
            setFresh(result.key);
            setCopied(false);
            setName("");
          });
        }}
      >
        <Field label="Key name">
          {(ids) => (
            <Input
              {...ids}
              value={name}
              maxLength={60}
              required
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <Field label="Expires after">
          {(ids) => (
            <select
              {...ids}
              className={nativeSelect}
              value={days}
              onChange={(event) => setDays(Number(event.target.value) as (typeof DAYS)[number])}
            >
              {DAYS.map((value) => (
                <option key={value} value={value}>
                  {value} days
                </option>
              ))}
            </select>
          )}
        </Field>
        <Button type="submit" disabled={busy || !name.trim()}>
          Create key
        </Button>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {fresh ? (
        <section aria-label="New API key" className="grid gap-3 rounded-lg border border-input p-4">
          <p role="status" className="text-sm text-foreground">
            Copy this key now. It is not stored and cannot be shown again.
          </p>
          <code className="break-all text-sm text-foreground">{fresh}</code>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                void navigator.clipboard.writeText(fresh).then(
                  () => setCopied(true),
                  () => setError("The key could not be copied. Select it and copy it by hand."),
                )
              }
            >
              {copied ? "Copied" : "Copy key"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setFresh("")}>
              Hide key
            </Button>
          </div>
        </section>
      ) : null}
      <section aria-label="Your API keys" className="grid gap-3">
        <h2 className="text-sm font-medium text-foreground">Your keys</h2>
        {keys === null && !error ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {keys?.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : null}
        <ul className="grid gap-2">
          {keys?.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3"
            >
              <div className="min-w-0">
                <p className="break-words text-sm text-foreground">
                  {key.name} <span className="font-mono text-muted-foreground">…{key.hint}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Expires {when(key.expiresAt)} ·{" "}
                  {key.lastUsedAt ? `last used ${when(key.lastUsedAt)}` : "never used"}
                </p>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    aria-label={`Revoke ${key.name}`}
                  >
                    Revoke
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke this key?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Anything using {key.name} is refused from its next request.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        void run(async () => {
                          await revokeApiKey({ data: { id: key.id } });
                          setFresh("");
                        })
                      }
                    >
                      Revoke
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Using a key" className="grid gap-3 text-sm text-muted-foreground">
        <h2 className="font-medium text-foreground">Using a key</h2>
        <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-foreground" tabIndex={0}>
          {`GET /api/v1/artifacts\nGET /api/v1/artifacts/{id}\nAuthorization: Bearer qsr_…`}
        </pre>
        <p>
          Replies are JSON. Keep the key on a server: a page on another site cannot call this API.
          Limit: 60 requests a minute for your account.
        </p>
      </section>
    </div>
  );
}
