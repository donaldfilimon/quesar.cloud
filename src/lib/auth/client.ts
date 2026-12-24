/**
 * Browser client for the Rust server's `/api/auth/*` (server/crates/quesar-server/src/auth).
 * The session rides an HttpOnly `__Host-` cookie, so this module never sees a token.
 *
 * Each call resolves to `{ data, error }`: `error` is the server's refusal, with its
 * `code` and `status`. Only a request that never got an answer (offline) rejects.
 */
import { useSyncExternalStore } from "react";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { ApiError, apiRequest } from "@/lib/api/client";
import { safeInternalPath } from "@/lib/internal";
import { signInErrorURL } from "./callback";
import { SOCIAL_PROVIDERS, type SignInMethods, type SocialProviderId } from "./providers";

export { SOCIAL_PROVIDERS };

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: string;
}

export interface CurrentSession {
  user: AuthUser;
  session: { id: string; createdAt: string; expiresAt: string };
}

export interface SessionRow {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  /** The session this request came from. */
  current: boolean;
}

export interface PasskeyRow {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: string | null;
}

export type AuthResult<T> = { data: T; error: null } | { data: null; error: ApiError };

async function call<T>(path: string, body?: unknown): Promise<AuthResult<T>> {
  try {
    const data = await apiRequest<T>(
      `/api/auth${path}`,
      body === undefined ? { method: "GET" } : { body },
    );
    return { data, error: null };
  } catch (error) {
    if (error instanceof ApiError) return { data: null, error };
    throw error;
  }
}

/* The current session, shared by every component that asks for it. */

export interface SessionState {
  data: CurrentSession | null;
  /** True until the first answer; `data: null` is not "signed out" before then. */
  isPending: boolean;
}

const PENDING: SessionState = { data: null, isPending: true };
let sessionState = PENDING;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function setSession(data: CurrentSession | null) {
  sessionState = { data, isPending: false };
  for (const listener of listeners) listener();
}

/** Ask the server again. A request that fails keeps what is known, so a blip signs nobody out. */
export function refreshSession(): Promise<void> {
  loading ??= call<CurrentSession | null>("/session")
    .then(({ data, error }) => setSession(error ? sessionState.data : data))
    .catch(() => setSession(sessionState.data))
    .finally(() => {
      loading = undefined;
    });
  return loading;
}

/** Another tab may have signed in or out while this one was hidden. */
function onVisible() {
  if (document.visibilityState === "visible") void refreshSession();
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    document.addEventListener("visibilitychange", onVisible);
    if (sessionState.isPending) void refreshSession();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Prerendered HTML and the first client render are always the pending state. */
function useSession(): SessionState {
  return useSyncExternalStore(
    subscribe,
    () => sessionState,
    () => PENDING,
  );
}

/* Passkeys. The WebAuthn helper loads on use: the header imports this module on every page. */

type Ceremony<T> = { flowId: string; options: T };

/** The browser's own refusal (cancelled, timed out, already registered) as an `ApiError`. */
function ceremonyError(error: unknown, fallback: string): ApiError {
  const name = error instanceof Error ? error.name : "Error";
  const message =
    name === "NotAllowedError" || name === "AbortError"
      ? "The passkey prompt was cancelled or timed out."
      : name === "InvalidStateError"
        ? "This device already has a passkey for this account."
        : fallback;
  return new ApiError({ name, code: "PASSKEY_CEREMONY_FAILED", message }, 0);
}

async function addPasskey({ name }: { name: string }): Promise<AuthResult<PasskeyRow>> {
  const started = await call<Ceremony<PublicKeyCredentialCreationOptionsJSON>>(
    "/passkey/register/options",
    {},
  );
  if (started.error) return started;
  const { flowId, options } = started.data;
  let credential: unknown;
  try {
    const { startRegistration } = await import("@simplewebauthn/browser");
    credential = await startRegistration({ optionsJSON: options });
  } catch (error) {
    return { data: null, error: ceremonyError(error, "The passkey was not added.") };
  }
  const added = await call<{ passkey: PasskeyRow }>("/passkey/register/verify", {
    flowId,
    credential,
    name,
  });
  return added.error ? added : { data: added.data.passkey, error: null };
}

async function signInPasskey(): Promise<AuthResult<CurrentSession>> {
  const started = await call<Ceremony<PublicKeyCredentialRequestOptionsJSON>>(
    "/passkey/authenticate/options",
    {},
  );
  if (started.error) return started;
  const { flowId, options } = started.data;
  let credential: unknown;
  try {
    const { startAuthentication } = await import("@simplewebauthn/browser");
    credential = await startAuthentication({ optionsJSON: options });
  } catch (error) {
    return { data: null, error: ceremonyError(error, "Passkey sign-in failed.") };
  }
  return call("/passkey/authenticate/verify", { flowId, credential });
}

export const authClient = {
  useSession,
  signUp: {
    email: (input: { name: string; email: string; password: string }) =>
      call<CurrentSession>("/sign-up", input),
  },
  signIn: {
    email: (input: { email: string; password: string }) => call<CurrentSession>("/sign-in", input),
    passkey: signInPasskey,
  },
  signOut: () => call<object>("/sign-out", {}),
  async updateUser(input: { name: string }) {
    const result = await call<{ user: AuthUser }>("/profile", input);
    if (!result.error) await refreshSession();
    return result;
  },
  async listSessions(): Promise<AuthResult<SessionRow[]>> {
    const { data, error } = await call<{ sessions: SessionRow[] }>("/sessions");
    return error ? { data: null, error } : { data: data.sessions, error: null };
  },
  revokeSession: (input: { id: string }) => call<object>("/sessions/revoke", input),
  revokeOtherSessions: () => call<{ revoked: number }>("/sessions/revoke-others", {}),
  deleteUser: (input: { password?: string }) => call<object>("/delete-account", input),
  passkey: {
    async listUserPasskeys(): Promise<AuthResult<PasskeyRow[]>> {
      const { data, error } = await call<{ passkeys: PasskeyRow[] }>("/passkeys");
      return error ? { data: null, error } : { data: data.passkeys, error: null };
    },
    addPasskey,
    deletePasskey: (input: { id: string }) => call<object>("/passkey/delete", input),
  },
};

/**
 * The sign-in methods this deployment can actually complete, so the sign-in page
 * renders only working buttons. Credentials never leave the server; only which
 * providers are configured does.
 */
export function getSignInMethods(): Promise<SignInMethods> {
  return apiRequest("/api/auth/methods", { method: "GET" });
}

/** Start sign-in with a social provider: a full-page redirect to it and back. */
export async function signInWithProvider(
  provider: SocialProviderId,
  opts: { callbackURL?: string; errorCallbackURL?: string } = {},
): Promise<void> {
  const callbackURL = safeInternalPath(opts.callbackURL ?? "/");
  const { data, error } = await call<{ url: string }>(`/oauth/${provider}/start`, {
    callbackURL,
    errorCallbackURL: opts.errorCallbackURL ?? signInErrorURL(callbackURL),
  });
  if (error) throw error;
  if (!data.url) throw new Error("Sign-in did not start. Try again.");
  window.location.href = data.url;
}

/** Sign in with a passkey already registered on this device or synced to it. */
export async function signInWithPasskey(): Promise<void> {
  const { error } = await signInPasskey();
  if (error) throw error;
}

/**
 * Sign out, then redirect. Rejects when the server does not confirm: the
 * session is an HttpOnly cookie only the server can clear, so redirecting
 * anyway would report a sign-out that did not happen. `<UserButton />` handles
 * that; a hand-rolled control must catch it and let the visitor retry.
 */
export async function signOut(redirectTo = "/"): Promise<void> {
  const { error } = await authClient.signOut();
  if (error) throw error;
  window.location.href = redirectTo;
}
