import { Link, useRouterState } from "@/framework/router";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { recoveryForPathname, SUGGESTED_DESTINATIONS } from "@/lib/mlai/not-found";

/**
 * Root `notFoundComponent`. Ported from mlai `src/views/NotFound.tsx`: the
 * recovery copy is section-aware (`/docs/x` points back to the docs, and so
 * on). The path comes from the router location, which is the same on the
 * server and the client, so there is no hydration mismatch to paper over.
 */
export function NotFound() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const recovery = recoveryForPathname(pathname);

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-2xl flex-col justify-center px-4 py-24 text-center sm:px-6">
      <h1 className="text-4xl sm:text-5xl">{recovery.title}</h1>
      <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
        {recovery.body}
      </p>
      <div className="mt-8 flex justify-center">
        <Button asChild size="lg">
          <Link to={recovery.backTo as never}>
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            {recovery.backLabel}
          </Link>
        </Button>
      </div>
      <div className="mt-12 border-t border-border pt-8">
        <p className="text-xs text-muted-foreground">Or jump to</p>
        <ul className="mt-4 flex flex-wrap justify-center gap-3">
          {SUGGESTED_DESTINATIONS.map((item) => (
            <li key={item.to}>
              <Button asChild variant="outline">
                <Link to={item.to}>{item.label}</Link>
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
