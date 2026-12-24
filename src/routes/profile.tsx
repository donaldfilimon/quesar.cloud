import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@/framework/router";
import { AppFrame } from "@/components/app/app-frame";
import { ErrorNote } from "@/components/app/states";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AccountCard, NameForm, type SaveName } from "@/components/profile/account-card";
import { DeleteAccountCard } from "@/components/profile/delete-account-card";
import { PasskeysCard } from "@/components/profile/passkeys-card";
import { BillingCard, type BillingState } from "@/components/profile/billing-card";
import { SessionsCard, type SessionsState } from "@/components/profile/sessions-card";
import { Button } from "@/components/ui/button";
import { RequireSession } from "@/lib/auth/gates";
import { authClient, signOut } from "@/lib/auth/client";
import type { AppUser } from "@/lib/auth/use-current-user";
import { createCheckout, getBillingPlans } from "@/lib/billing";
import { getProfile, type ProfileRecord } from "@/lib/profile";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/profile")({
  head: () => {
    const head = pageHead(
      "Profile — Quesar",
      "Your Quesar account: display name, sign-in methods, sessions, and billing.",
    );
    return { meta: [...head.meta, { name: "robots", content: "noindex" }] };
  },
  component: ProfilePage,
});

const SESSIONS_FAILED = "Sessions could not be loaded. Try again in a moment.";

function ProfilePage() {
  return (
    <RequireSession feature="Your profile">{(user) => <ProfileInner user={user} />}</RequireSession>
  );
}

function ProfileInner({ user }: { user: AppUser }) {
  const [profile, setProfile] = useState<ProfileRecord | null | "error">(null);

  const loadProfile = useCallback(() => {
    getProfile()
      .then((record) => setProfile(record))
      .catch(() => setProfile("error"));
  }, []);
  useEffect(loadProfile, [loadProfile]);

  const record = profile && profile !== "error" ? profile : null;
  const account = {
    name: record?.name ?? user.displayName,
    email: record?.email ?? user.primaryEmail,
    image: record?.image ?? user.profileImageUrl,
    emailVerified: record ? record.emailVerified : null,
    providers: record ? record.providers : null,
  };

  const saveName: SaveName = async (name) => {
    const { error } = await authClient.updateUser({ name });
    if (error) return { ok: false, error: error.message };
    loadProfile();
    return { ok: true };
  };

  return (
    <AppFrame
      title={account.name ?? account.email ?? "Operator"}
      lede="Your account, the devices signed in to it, and billing. Field notes live under this account; workspace documents stay in this browser."
    >
      <div className="flex max-w-3xl flex-col gap-6">
        {profile === "error" ? (
          <ErrorNote>
            Account details could not be loaded. Showing what the session knows.
          </ErrorNote>
        ) : null}
        <AccountCard account={account} />
        <NameForm initialName={account.name ?? ""} onSave={saveName} />
        <PasskeysCard />
        <SessionsPanel />
        <SignOutCard />
        <BillingPanel />
        <DeleteAccountCard
          email={account.email}
          hasPassword={Boolean(account.providers?.includes("credential"))}
        />
      </div>
    </AppFrame>
  );
}

function SignOutCard() {
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>This device</h2>
        </CardTitle>
        <CardDescription>
          Signed in. Notes are queried with your account id, not a client-supplied one.
        </CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              setFailed(false);
              void signOut("/").catch(() => {
                setSigningOut(false);
                setFailed(true);
              });
            }}
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </CardAction>
      </CardHeader>
      {failed ? (
        <CardContent>
          <ErrorNote>Sign-out failed. You are still signed in. Try again.</ErrorNote>
        </CardContent>
      ) : null}
    </Card>
  );
}

function SessionsPanel() {
  const [state, setState] = useState<SessionsState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // State is only set from the settled promise, so the mount effect below
  // never updates state synchronously.
  const load = useCallback(
    () =>
      authClient.listSessions().then(
        ({ data: sessions, error }) => {
          if (error) {
            // `/api/auth/sessions` answers 403 SESSION_NOT_FRESH once this sign-in is older than a day.
            const stale = error.status === 403 || error.code === "SESSION_NOT_FRESH";
            setState(stale ? { kind: "stale" } : { kind: "error", message: SESSIONS_FAILED });
            return;
          }
          setState({ kind: "ready", sessions });
        },
        () => {
          setState({ kind: "error", message: SESSIONS_FAILED });
        },
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<{ error: Error | null }>, done: string) {
    setBusy(true);
    setNotice(null);
    try {
      const { error } = await action();
      setNotice(error ? error.message : done);
      await load();
    } catch {
      setNotice("That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutEverywhere() {
    setBusy(true);
    setNotice(null);
    // Revoke the others, then end this session through `signOut`, which also
    // reports a sign-out only once the server confirms it.
    let revoked: boolean;
    try {
      const { error } = await authClient.revokeOtherSessions();
      revoked = !error;
    } catch {
      revoked = false;
    }
    if (!revoked) {
      setNotice("Other sessions could not be revoked. Nothing was signed out. Try again.");
      setBusy(false);
      return;
    }
    try {
      await signOut("/");
    } catch {
      setNotice(
        "Other sessions were revoked, but this device could not be signed out. Use Sign out to try again.",
      );
      setBusy(false);
      void load();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <SessionsCard
        state={state}
        busy={busy}
        onRevoke={(id) => void run(() => authClient.revokeSession({ id }), "Session revoked.")}
        onRevokeOthers={() =>
          void run(() => authClient.revokeOtherSessions(), "Other sessions revoked.")
        }
        onSignOutEverywhere={() => void signOutEverywhere()}
      />
      {notice ? (
        <p className="text-sm text-muted-foreground" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function BillingPanel() {
  const [state, setState] = useState<BillingState>({ kind: "loading" });
  const [pendingPlan, setPendingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error: string; nextStep?: string } | null>(null);

  useEffect(() => {
    getBillingPlans()
      .then((result) => setState({ kind: "loaded", result }))
      .catch(() => setState({ kind: "error" }));
  }, []);

  async function checkout(planId: string) {
    setPendingPlan(planId);
    setMessage(null);
    try {
      const result = await createCheckout({ data: { planId } });
      if (result.ok) {
        window.location.href = result.url;
        return;
      }
      setMessage({ error: result.error, nextStep: result.nextStep });
    } catch {
      // Only faults the server did not speak for land here; don't guess the cause.
      setMessage({ error: "Checkout could not be started. Please try again." });
    }
    setPendingPlan(null);
  }

  return (
    <BillingCard
      state={state}
      pendingPlan={pendingPlan}
      message={message}
      onCheckout={(id) => void checkout(id)}
    />
  );
}
