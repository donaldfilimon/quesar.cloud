"use client";

import type { ReactNode } from "react";
import { NotFound } from "@/components/site/not-found";
import { SiteShell } from "@/components/site/shell";
import { usePageViewTelemetry } from "@/lib/telemetry";
import { HeadTags } from "./route-view";

/** The client half of `src/routes/__root.tsx`: telemetry and site chrome. */
export function RootShell({ children }: { children: ReactNode }) {
  usePageViewTelemetry();
  return <SiteShell>{children}</SiteShell>;
}

/** The root `notFoundComponent`, with the head the 404 page needs. */
export function RootNotFound() {
  return (
    <>
      <HeadTags
        canonical={false}
        head={{
          meta: [{ title: "Page not found — Quesar" }, { name: "robots", content: "noindex" }],
        }}
      />
      <NotFound />
    </>
  );
}
