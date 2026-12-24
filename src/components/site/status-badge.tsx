import { Badge } from "@/components/ui/badge";
import { statusCopy } from "@/lib/status-copy";
import { type StatusKind } from "@/lib/site-identity";
import { cn } from "@/lib/utils";

const tone: Record<StatusKind, string> = {
  current: "text-success",
  partial: "text-warning",
  experimental: "text-warning",
  development: "text-warning",
  planned: "text-muted-foreground",
  research: "text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: StatusKind; className?: string }) {
  const copy = statusCopy[status];
  return (
    <Badge variant="outline" className={cn(tone[status], className)} title={copy.meaning}>
      <span aria-hidden="true">{copy.mark}</span>
      {copy.label}
    </Badge>
  );
}
