import { authClient } from "./client";
import { staticSite } from "@/lib/static-site";

/** Normalized user shape used across the app. */
export type AppUser = {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  profileImageUrl: string | null;
};

/** `useCurrentUserState()` result: the user plus the session-loading flag. */
export type CurrentUserState = {
  /** The user — `null` BOTH while the session loads and when signed out. */
  user: AppUser | null;
  /** True while the session is still resolving — don't treat `user: null` as signed out yet. */
  isPending: boolean;
};

/**
 * Current user + loading state: `user` is `null` while the session resolves
 * (`isPending: true`) and when signed out (`isPending: false`).
 *
 * Protect a route by waiting out `isPending` before acting on `user` (or use
 * `RequireSession` in `./gates`): redirecting on `user: null` alone bounces
 * signed-in visitors to sign-in on every hard reload.
 */
export function useCurrentUserState(): CurrentUserState {
  // Static GitHub Pages build: no auth server exists, so there is never a user.
  if (staticSite) return { user: null, isPending: false };
  const { data, isPending } = authClient.useSession();
  const user = data?.user;
  return {
    user: user
      ? {
          id: user.id,
          displayName: user.name || null,
          primaryEmail: user.email || null,
          profileImageUrl: user.image,
        }
      : null,
    isPending,
  };
}

/**
 * Convenience view of `useCurrentUserState().user` for display (e.g.
 * `user?.displayName ?? "Guest"`). NOTE: `null` means *loading OR signed out* —
 * for redirects/guards use `useCurrentUserState()` and check `isPending`.
 */
export function useCurrentUser(): AppUser | null {
  return useCurrentUserState().user;
}
