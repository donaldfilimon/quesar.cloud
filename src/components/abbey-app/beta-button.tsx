import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { release } from "@/lib/abbey-app/site";
import { cn } from "@/lib/utils";

/** Links to the TestFlight beta, with the words set in `abbey-beta.ts`. */
export function BetaButton({
  long = false,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "asChild" | "children"> & { long?: boolean }) {
  return (
    <Button
      asChild
      className={cn("h-auto min-h-11 rounded-full px-5 text-base font-semibold", className)}
      {...props}
    >
      <a href={release.href} rel="noreferrer">
        {long ? release.long : release.short}
      </a>
    </Button>
  );
}
