import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Provenance = "measured" | "target" | "reported";

const PROVENANCE = {
  measured: {
    glyph: "●",
    label: "Measured",
    description: "Present in source, reproduced locally, or a configuration fact.",
    chip: "text-success",
  },
  target: {
    glyph: "○",
    label: "Target",
    description: "Engineering goal. Never a result.",
    chip: "text-warning",
  },
  reported: {
    glyph: "◆",
    label: "Reported",
    description: "Cited from a named source. Not re-measured here.",
    chip: "text-link",
  },
} as const;

export function ProvTag({ tag, className }: { tag: Provenance; className?: string }) {
  const { glyph, label, chip } = PROVENANCE[tag];
  return (
    <Badge variant="outline" className={cn(chip, className)}>
      <span aria-hidden="true">{glyph}</span>
      {label}
    </Badge>
  );
}

export function ProvLegend({ className }: { className?: string }) {
  return (
    <dl
      className={cn("flex flex-col gap-2 text-xs text-muted-foreground", className)}
      aria-label="How figures on this site are labeled"
    >
      {(Object.keys(PROVENANCE) as Provenance[]).map((tag) => (
        <div key={tag} className="flex items-center gap-2">
          <dt>
            <ProvTag tag={tag} />
          </dt>
          <dd>{PROVENANCE[tag].description}</dd>
        </div>
      ))}
    </dl>
  );
}
