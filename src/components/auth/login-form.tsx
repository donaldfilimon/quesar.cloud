import { zodResolver } from "@hookform/resolvers/zod";
import { getRouteApi, Link } from "@/framework/router";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { InfoIcon } from "lucide-react";
import { ErrorNote } from "@/components/app/states";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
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
      <div className="flex min-h-[60dvh] items-center justify-center gap-2.5 px-4 text-sm text-muted-foreground">
        <Spinner />
        Continuing to field notes…
      </div>
    );
  }

  const { errors } = form.formState;
  const alternatives = methods.passkey || offeredProviders.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-8 px-4 py-14 sm:py-20">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl">{mode === "signup" ? "Create an account" : "Sign in"}</h1>
        <p className="text-muted-foreground">
          The desk calls Abbey, Aviva, Abi, Quesar, and WDBX through the site API. Field notes stay
          on the same account.
        </p>
      </header>

      {error ? <ErrorNote>{signInFailureCopy[error]}</ErrorNote> : null}

      {!methods.email && !alternatives ? (
        <Alert role="note">
          <InfoIcon />
          <AlertDescription>Sign-in is not available on this deployment.</AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col gap-5">
          {alternatives ? (
            <>
              <div className="flex flex-col gap-2">
                {methods.passkey && mode === "signin" ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void continueWithPasskey()}
                  >
                    {pending === "passkey" ? "Waiting for your passkey…" : "Sign in with a passkey"}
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
              {mode === "signin" || offeredProviders.length > 0 ? (
                <FieldSeparator>or email</FieldSeparator>
              ) : null}
            </>
          ) : null}

          <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
            <FieldGroup>
              {mode === "signup" ? (
                <Field>
                  <FieldLabel htmlFor="name">Name</FieldLabel>
                  <Input id="name" autoComplete="name" {...form.register("name")} />
                </Field>
              ) : null}
              <Field data-invalid={errors.email ? true : undefined}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="username webauthn"
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  {...form.register("email")}
                />
                {errors.email ? (
                  <FieldError id="email-error">{errors.email.message}</FieldError>
                ) : null}
              </Field>
              <Field data-invalid={errors.password ? true : undefined}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    {...form.register("password")}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      aria-controls="password"
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                {errors.password ? (
                  <FieldError id="password-error">{errors.password.message}</FieldError>
                ) : mode === "signup" ? (
                  <FieldDescription>
                    At least 8 characters. Stored as a hash, not the password itself.
                  </FieldDescription>
                ) : null}
              </Field>
              {errors.root ? <FieldError>{errors.root.message}</FieldError> : null}
              <Button type="submit" disabled={busy}>
                {form.formState.isSubmitting
                  ? "Working…"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in with email"}
              </Button>
            </FieldGroup>
          </form>

          <Button
            type="button"
            variant="ghost"
            disabled={busy}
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
            {mode === "signup" ? "Already have an account? Sign in" : "Need an account? Create one"}
          </Button>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        After sign-in you land on the desk. Field notes stay at{" "}
        <Link to="/console" className="text-link">
          the console
        </Link>
        .
      </p>
    </div>
  );
}
