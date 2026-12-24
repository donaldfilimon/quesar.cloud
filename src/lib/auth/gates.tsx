import { Link, useNavigate, useRouter } from "@/framework/router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";
import { signOut } from "./client";
import { ServerOnlyNotice } from "@/components/site/server-only-notice";
import { staticSite } from "@/lib/static-site";
import { useCurrentUser, useCurrentUserState, type AppUser } from "./use-current-user";

/**
 * Auth state components — plain wrappers around `useCurrentUserState()`.
 *
 * While the session is still resolving, gates that care about signed-out state
 * render nothing so there's no signed-out flash on hard reload.
 */

/** Where `RedirectToSignIn` sends signed-out visitors. */
const SIGN_IN_PATH = "/login";

/** Render children only when a user is signed in. */
export function SignedIn({ children }: { children: ReactNode }) {
  const { user } = useCurrentUserState();
  return user ? <>{children}</> : null;
}

/**
 * Render children only once we KNOW the visitor is signed out (`isPending` has
 * cleared and there is no user). Hidden while the session is still loading.
 */
export function SignedOut({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending || user) return null;
  return <>{children}</>;
}

/**
 * Client-side redirect to the sign-in route (TanStack `<Navigate>` — NOT a full
 * `window.location` reload). A hard navigation re-bootstraps the SPA and re-runs
 * session loading, which feels like a second "Loading…" on /login.
 *
 * Guard routes by waiting out `isPending` first (see `use-current-user`), then
 * render this.
 */
function RedirectToSignIn({ to = SIGN_IN_PATH }: { to?: string }) {
  const navigate = useNavigate();
  const router = useRouter();
  // Capture where the visitor was at mount. Reading the live location instead
  // picks up /login once the redirect starts, and nests ?next=/login?next=….
  const [next] = useState(
    () => `${router.state.location.pathname}${router.state.location.searchStr ?? ""}`,
  );
  // Navigate exactly once. `<Navigate search={{ next }}>` re-fires navigate()
  // on every render (its props object is new each time), and a gated page
  // re-renders while that navigation is pending: "Maximum update depth".
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    if (router.state.location.pathname === SIGN_IN_PATH) return;
    if (to !== SIGN_IN_PATH) void navigate({ to, replace: true });
    else void navigate({ to: "/login", search: { next: next || "/console" }, replace: true });
  }, [navigate, next, router, to]);
  return <SessionWait>Redirecting to sign in…</SessionWait>;
}

/** Fills the page (or the app frame's column) while the session settles. */
function SessionWait({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center gap-2.5 px-4 text-sm text-muted-foreground">
      <Spinner />
      {children}
    </div>
  );
}

/** Wait out session load, then render with the signed-in user or send them to login. */
export function RequireSession({
  children,
  feature = "This page",
}: {
  children: (user: AppUser) => ReactNode;
  feature?: string;
}) {
  const { user, isPending } = useCurrentUserState();
  if (staticSite) return <ServerOnlyNotice feature={feature} className="my-24" />;
  if (isPending) {
    return <SessionWait>Loading session…</SessionWait>;
  }
  if (!user) return <RedirectToSignIn />;
  return <>{children(user)}</>;
}

/**
 * Signed-in identity chip + sign-out.
 */
export function UserButton() {
  const user = useCurrentUser();
  // Sign-out can take a moment (and can fail when deployed), so the control
  // shows it is working and cannot be fired twice.
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  if (!user) return null;
  const label = user.displayName ?? user.primaryEmail ?? "Account";
  const initial = label.charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex size-11 items-center justify-center rounded-full"
        aria-label={`Account menu for ${label}`}
      >
        <Avatar>
          {user.profileImageUrl ? <AvatarImage src={user.profileImageUrl} alt="" /> : null}
          <AvatarFallback>{initial}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>Signed in</DropdownMenuLabel>
        <p className="px-3 pb-2 text-sm text-foreground">{label}</p>
        {user.primaryEmail && user.primaryEmail !== label ? (
          <p className="-mt-1 px-3 pb-2 text-xs text-muted-foreground">{user.primaryEmail}</p>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/console" className="no-underline">
            Console
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/console/workspace" className="no-underline">
            Workspace
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/profile" className="no-underline">
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault();
            setSigningOut(true);
            setSignOutFailed(false);
            void signOut().catch(() => {
              setSigningOut(false);
              setSignOutFailed(true);
            });
          }}
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
        {signOutFailed ? (
          <p role="alert" className="px-3 py-2 text-sm text-destructive">
            Sign-out failed. You are still signed in. Try again.
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
