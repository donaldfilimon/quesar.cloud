import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";
import { confirmationMatches, deletionError } from "./delete-account";

/**
 * Permanently delete the signed-in account. The server purges notes, consents,
 * audits and workspace connections (revoking Google grants) before it
 * removes the user; contact inquiries are kept but unlinked.
 */
export function DeleteAccountCard({
  email,
  hasPassword,
}: {
  email: string | null;
  hasPassword: boolean;
}) {
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "deleting" | "error">("idle");
  const [error, setError] = useState("");
  const ready = confirmationMatches(typed, email) && (!hasPassword || password.length > 0);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ready || status === "deleting") return;
    setStatus("deleting");
    setError("");
    const { error: failure } = await authClient.deleteUser(hasPassword ? { password } : {});
    if (failure) {
      setStatus("error");
      setError(deletionError(failure.code, failure.message));
      return;
    }
    window.location.assign("/");
  }

  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Delete account</h2>
          </CardTitle>
          <CardDescription>
            Permanently deletes this account, its sessions, field notes, chat consents and encrypted
            audits, and any workspace connections (provider revocation is attempted). Contact
            inquiries you sent are kept, without your account attached. This cannot be undone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="delete-confirm">Type your email to confirm</FieldLabel>
              <Input
                id="delete-confirm"
                autoComplete="off"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={email ?? ""}
              />
            </Field>
            {hasPassword ? (
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="delete-password">Password</FieldLabel>
                <Input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={error ? true : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            ) : null}
            {error ? <FieldError>{error}</FieldError> : null}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" variant="destructive" disabled={!ready || status === "deleting"}>
            {status === "deleting" ? <Spinner data-icon="inline-start" /> : null}
            {status === "deleting" ? "Deleting…" : "Delete my account"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
