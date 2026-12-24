import { zodResolver } from "@hookform/resolvers/zod";
import { getRouteApi, Link } from "@/framework/router";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SOCIAL_PROVIDERS,
  authClient,
  getSignInMethods,
  signInWithPasskey,
  signInWithProvider,
} from "@/lib/auth/client";
import type { SignInMethods, SocialProviderId } from "@/lib/auth/providers";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { signInFailureCopy } from "@/lib/auth/callback";

/**
 * The /login form. Kept out of the route file: the router's code splitter
 * leaves top-level statements of a route file in the main bundle, and the
 * zod schema below would drag zod into every page.
 */
const Route = getRouteApi("/login");

const schema = z.object({
  name: z.string().optional(),
  email: z.string().email("Enter a valid email."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

type FormValues = z.infer<typeof schema>;

/** Until the server answers, and if it cannot: email sign-in, which says so itself when it fails. */
const EMAIL_ONLY: SignInMethods = { email: true, passkey: false, social: [] };

/** The page is prerendered, so the deployment's methods load in the browser. */
export function LoginForm() {
  const [methods, setMethods] = useState(EMAIL_ONLY);
  useEffect(() => {
    let cancelled = false;
    getSignInMethods().then(
      (offered) => {
        if (!cancelled) setMethods(offered);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return <LoginFields methods={methods} />;
}

export function LoginFields({ methods }: { methods: SignInMethods }) {
  const { user, isPending } = useCurrentUserState();
  const { next = "/dashboard", mode = "signin", error } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [pending, setPending] = useState<SocialProviderId | "passkey" | "email" | null>(null);
  const inFlight = useRef(false);
  const offeredProviders = SOCIAL_PROVIDERS.filter((provider) =>
    methods.social.includes(provider.id),
  );

  async function continueWith(provider: SocialProviderId) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(provider);
    try {
      await signInWithProvider(provider, { callbackURL: next });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed.");
      inFlight.current = false;
      setPending(null);
    }
  }

  async function continueWithPasskey() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending("passkey");
    try {
      await signInWithPasskey();
      window.location.assign(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Passkey sign-in failed.");
      inFlight.current = false;
      setPending(null);
    }
  }
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending("email");
    let succeeded = false;
    try {
      const result =
        mode === "signup"
          ? await authClient.signUp.email({
              email: values.email,
              password: values.password,
              name: values.name?.trim() || values.email.split("@")[0],
            })
          : await authClient.signIn.email({ email: values.email, password: values.password });
      if (result.error) {
        const message = result.error.message;
        form.setError("root", { message });
        toast.error(message);
        return;
      }
      toast.success(mode === "signup" ? "Account created." : "Signed in.");
      window.location.assign(next);
      succeeded = true;
    } catch {
      form.setError("root", { message: "Sign-in failed. Try again." });
      toast.error("Sign-in failed. Try again.");
    } finally {
      if (!succeeded) {
        inFlight.current = false;
        setPending(null);
      }
    }
  }

  useEffect(() => {
    if (!isPending && user) window.location.assign(next);
  }, [isPending, user, next]);

  const busy = pending !== null || form.formState.isSubmitting;

  if (!isPending && user) {
    return (
      <p className="mx-auto max-w-md px-4 py-16 text-sm text-muted-foreground">
        Continuing to field notes…
      </p>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:py-16">
      <aside className="order-2 lg:order-1">
        <p className="text-xs text-primary">After sign-in</p>
        <h2 className="mt-3 text-3xl tracking-tight sm:text-4xl">One desk. Five systems.</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          {[
            ["Abbey", "Care first"],
            ["Aviva", "Clarity always"],
            ["Abi", "Competence"],
            ["Quesar", "Inspect the stack"],
            ["WDBX", "Retrieve, then cite"],
          ].map(([title, line]) => (
            <li key={title} className="rounded-xl border border-border bg-card p-4">
              <p className="text-lg">{title}</p>
              <p className="mt-1 text-sm leading-6 text-foreground">{line}</p>
            </li>
          ))}
        </ul>
      </aside>
      <div className="order-1 grid gap-8 lg:order-2">
        <header>
          <p className="text-xs text-link">Quesar desk</p>
          <h1 className="mt-3 text-4xl tracking-tight">
            {mode === "signup" ? "Create an account" : "Sign in"}
          </h1>
          <p className="mt-3 max-w-[66ch] text-base leading-7 text-foreground">
            The desk calls Abbey, Aviva, Abi, Quesar, and WDBX through the site API. Field notes
            stay on the same account.
          </p>
          {error ? (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {signInFailureCopy[error]}
            </p>
          ) : null}
        </header>

        {!methods.email && !methods.passkey && offeredProviders.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Sign-in is not available on this deployment.
          </p>
        ) : (
          <>
            {methods.passkey || offeredProviders.length > 0 ? (
              <>
                <div className="flex flex-col gap-2">
                  {methods.passkey && mode === "signin" ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void continueWithPasskey()}
                    >
                      {pending === "passkey"
                        ? "Waiting for your passkey…"
                        : "Sign in with a passkey"}
                    </Button>
                  ) : null}
                  {offeredProviders.map((provider) => (
                    <Button
                      key={provider.id}
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void continueWith(provider.id)}
                    >
                      {pending === provider.id
                        ? `Opening ${provider.label}…`
                        : `Continue with ${provider.label}`}
                    </Button>
                  ))}
                </div>

                <p className="text-center text-xs text-muted-foreground">or email</p>
              </>
            ) : null}

            <form
              onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
              className="flex flex-col gap-3"
            >
              {mode === "signup" ? (
                <div>
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    autoComplete="name"
                    className="mt-1"
                    {...form.register("name")}
                  />
                </div>
              ) : null}
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="username webauthn"
                  className="mt-1"
                  aria-invalid={form.formState.errors.email ? true : undefined}
                  aria-describedby={form.formState.errors.email ? "email-error" : undefined}
                  {...form.register("email")}
                />
                {form.formState.errors.email ? (
                  <p id="email-error" className="mt-1 text-sm text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                ) : null}
              </div>
              <div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="password">Password</Label>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    aria-controls="password"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="mt-1"
                  aria-invalid={form.formState.errors.password ? true : undefined}
                  aria-describedby={form.formState.errors.password ? "password-error" : undefined}
                  {...form.register("password")}
                />
                {form.formState.errors.password ? (
                  <p id="password-error" className="mt-1 text-sm text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                ) : mode === "signup" ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    At least 8 characters. Stored as a hash, not the password itself.
                  </p>
                ) : null}
              </div>
              {form.formState.errors.root ? (
                <p className="text-sm text-destructive" role="alert">
                  {form.formState.errors.root.message}
                </p>
              ) : null}
              <Button type="submit" disabled={busy}>
                {form.formState.isSubmitting
                  ? "Working…"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in with email"}
              </Button>
            </form>

            <button
              type="button"
              disabled={busy}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={() => {
                if (inFlight.current) return;
                form.clearErrors();
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    mode: mode === "signup" ? "signin" : "signup",
                    error: undefined,
                  }),
                  replace: true,
                });
              }}
            >
              {mode === "signup"
                ? "Already have an account? Sign in"
                : "Need an account? Create one"}
            </button>
          </>
        )}

        <p className="text-sm leading-6 text-foreground">
          After sign-in you land on the desk. Field notes stay at{" "}
          <Link to="/console" className="text-primary">
            the console
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
