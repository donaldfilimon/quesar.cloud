import { lazy, Suspense, type ReactNode } from "react";
import { useHydrated } from "@/framework/router";
import { SiteFooter } from "./footer";
import { SiteHeader } from "./header";

// sonner (and its injected CSS) stays out of the main bundle: the toaster
// renders nothing until a toast exists, and every toast() call comes from a
// user action after hydration, by which time this chunk has loaded.
const AppToaster = lazy(() => import("./toaster").then((m) => ({ default: m.AppToaster })));

/**
 * Site chrome. Scroll position is the router's `scrollRestoration`; the route
 * tree is never remounted here, so state and focus survive navigation.
 */
export function SiteShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <SiteFooter />
      {hydrated ? (
        <Suspense fallback={null}>
          <AppToaster />
        </Suspense>
      ) : null}
    </div>
  );
}
