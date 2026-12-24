import { KeyRoundIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EmptyNote, ErrorNote, LoadingRows } from "@/components/app/states";
import { day, unexpected } from "@/components/console/format";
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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { staticSite } from "@/lib/static-site";
import { createApiKey, listApiKeys, revokeApiKey, type ApiKeySummary } from "@/lib/studio";
import { StudioField } from "./studio-frame";

const USAGE = "GET /api/v1/artifacts\nGET /api/v1/artifacts/{id}\nAuthorization: Bearer qsr_…";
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
    <div className="flex max-w-3xl flex-col gap-8">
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
        <StudioField label="Key name">
          {(ids) => (
            <Input
              {...ids}
              value={name}
              maxLength={60}
              required
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </StudioField>
        <StudioField label="Expires after">
          {(ids) => (
            <NativeSelect
              {...ids}
              className="w-full"
              value={days}
              onChange={(event) => setDays(Number(event.target.value) as (typeof DAYS)[number])}
            >
              {DAYS.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {value} days
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </StudioField>
        <Button type="submit" className="justify-self-start" disabled={busy || !name.trim()}>
          Create key
        </Button>
      </form>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {fresh ? (
        <section aria-label="New API key">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Your new key</h2>
              </CardTitle>
              <CardDescription role="status">
                Copy this key now. It is not stored and cannot be shown again.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <code className="font-mono text-sm break-all">{fresh}</code>
            </CardContent>
            <CardFooter className="flex-wrap gap-2">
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
            </CardFooter>
          </Card>
        </section>
      ) : null}
      <section aria-label="Your API keys" className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-foreground">Your keys</h2>
        {keys === null && !error ? <LoadingRows label="Loading…" rows={2} /> : null}
        {keys?.length === 0 ? (
          <EmptyNote icon={KeyRoundIcon} title="None yet.">
            Name a key above to create one.
          </EmptyNote>
        ) : null}
        {keys && keys.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((key) => (
                <TableRow key={key.id}>
                  <TableCell className="font-medium break-words whitespace-normal">
                    {key.name}
                    <span className="block font-mono font-normal text-muted-foreground">
                      …{key.hint}
                    </span>
                  </TableCell>
                  <TableCell>{day(key.expiresAt)}</TableCell>
                  <TableCell>{key.lastUsedAt ? day(key.lastUsedAt) : "Never"}</TableCell>
                  <TableCell className="text-right">
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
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
                            variant="destructive"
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
                    </AlertDialog>{" "}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </section>
      <section
        aria-label="Using a key"
        className="flex flex-col gap-3 text-sm text-muted-foreground"
      >
        <h2 className="font-medium text-foreground">Using a key</h2>
        <CodeBlock>
          <CodeBlockHeader>
            <CodeBlockTitle>HTTP</CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton type="button" value={USAGE} />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent className="text-foreground">{USAGE}</CodeBlockContent>
        </CodeBlock>
        <p>
          Replies are JSON. Keep the key on a server: a page on another site cannot call this API.
          Limit: 60 requests a minute for your account.
        </p>
      </section>
    </div>
  );
}
