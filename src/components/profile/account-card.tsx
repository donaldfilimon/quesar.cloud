import { useState, type FormEvent } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import {
  DISPLAY_NAME_MAX,
  providerLabel,
  validateDisplayName,
  verificationCopy,
} from "@/lib/profile";

export interface AccountView {
  name: string | null;
  email: string | null;
  image: string | null;
  /** Null while the profile row is loading or unavailable. */
  emailVerified: boolean | null;
  /** Null while loading or unavailable. */
  providers: string[] | null;
}

export function AccountCard({ account }: { account: AccountView }) {
  const facts = [
    ["Email verification", verificationCopy(account.emailVerified, account.providers)],
    [
      "Sign-in methods",
      account.providers === null
        ? "Unknown"
        : account.providers.length === 0
          ? "None linked"
          : account.providers.map(providerLabel).join(", "),
    ],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Account</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Item className="px-0 py-0">
          <ItemMedia>
            <Avatar className="size-12">
              {account.image ? <AvatarImage src={account.image} alt="" /> : null}
              <AvatarFallback className="text-base">
                {(account.name ?? account.email ?? "?").charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base">{account.name ?? "No display name"}</ItemTitle>
            <ItemDescription className="break-all">
              {account.email ?? "No email on this account"}
            </ItemDescription>
          </ItemContent>
        </Item>
        <dl className="divide-y border-t">
          {facts.map(([term, value]) => (
            <div key={term} className="grid gap-1 py-3 last:pb-0 sm:grid-cols-[12rem_1fr]">
              <dt className="text-muted-foreground">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export type SaveName = (name: string) => Promise<{ ok: true } | { ok: false; error: string }>;

/** Edit the display name. Mirrors mlai's per-field 80-character limit in the input itself. */
export function NameForm({ initialName, onSave }: { initialName: string; onSave: SaveName }) {
  const [name, setName] = useState(initialName);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = validateDisplayName(name);
    if (!check.ok) {
      setStatus({ tone: "error", text: check.error });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const result = await onSave(check.name);
      setStatus(
        result.ok
          ? { tone: "ok", text: "Display name updated." }
          : { tone: "error", text: result.error },
      );
      if (result.ok) setName(check.name);
    } catch {
      setStatus({
        tone: "error",
        text: "We couldn't save your name right now. Try again in a moment.",
      });
    } finally {
      setSaving(false);
    }
  }

  const invalid = status?.tone === "error";
  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Name</h2>
          </CardTitle>
          <CardDescription>Shown in the header and on notes.</CardDescription>
        </CardHeader>
        <CardContent>
          <Field data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="displayName">Display name</FieldLabel>
            <Input
              id="displayName"
              name="displayName"
              value={name}
              maxLength={DISPLAY_NAME_MAX}
              autoComplete="name"
              aria-invalid={invalid || undefined}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldDescription>Up to {DISPLAY_NAME_MAX} characters.</FieldDescription>
            {status ? (
              invalid ? (
                <FieldError>{status.text}</FieldError>
              ) : (
                <p className="text-sm text-success" role="status">
                  {status.text}
                </p>
              )
            ) : null}
          </Field>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? <Spinner data-icon="inline-start" /> : null}
            {saving ? "Saving…" : "Save name"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
