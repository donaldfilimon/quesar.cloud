import { Button } from "@/components/ui/button";
import { abbeyBeta } from "@/lib/abbey-beta";

/** The one public test: a plain link, so it works before any script loads. */
export function AbbeyBetaButton({ size }: { size?: "lg" }) {
  return (
    <Button asChild size={size}>
      <a href={abbeyBeta.href} rel="noreferrer">
        {abbeyBeta.label}
      </a>
    </Button>
  );
}

export type Shot = Readonly<{ src: string; width: number; height: number; alt: string }>;

export function AppShot({
  shot,
  className,
  eager = false,
}: {
  shot: Shot;
  className?: string;
  eager?: boolean;
}) {
  return (
    <img
      src={shot.src}
      width={shot.width}
      height={shot.height}
      alt={shot.alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={className}
    />
  );
}
