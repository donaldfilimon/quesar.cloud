import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { AuditRecord } from "@/lib/console";
import { cn } from "@/lib/utils";
import { day, when } from "./format";

function Turn({
  who,
  children,
  reply = false,
}: {
  who: string;
  children: string;
  reply?: boolean;
}) {
  return (
    <li className={cn("flex flex-col gap-1.5 rounded-lg p-3", reply ? "border" : "bg-muted")}>
      <span className="text-xs font-medium text-muted-foreground">{who}</span>
      <p className="break-words whitespace-pre-wrap">{children}</p>
    </li>
  );
}

/** A decrypted audit in a side panel: metadata, then the stored turns and reply. */
export function AuditView({ audit, onClose }: { audit: AuditRecord | null; onClose: () => void }) {
  return (
    <Sheet open={audit !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent className="w-full sm:max-w-xl">
        {audit ? (
          <>
            <SheetHeader className="border-b">
              <SheetTitle>Stored exchange</SheetTitle>
              <SheetDescription>
                {when(audit.createdAt)}, expires {day(audit.expiresAt)}
              </SheetDescription>
              <div className="flex flex-wrap gap-2 pt-1">
                <Badge variant="secondary">
                  {audit.provider} / {audit.model}
                </Badge>
                <Badge variant="outline">Policy {audit.policyVersion}</Badge>
              </div>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 text-sm">
              <ol className="flex flex-col gap-3">
                {audit.content.instructions ? (
                  <Turn who="agent instructions">{audit.content.instructions}</Turn>
                ) : null}
                {audit.content.messages.map((message, index) => (
                  <Turn key={index} who={message.role}>
                    {message.content}
                  </Turn>
                ))}
                <Turn who="reply" reply>
                  {audit.content.reply}
                </Turn>
              </ol>
              <dl className="flex flex-col gap-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Audit id</dt>
                  <dd className="font-mono break-all">{audit.id}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">SHA-256</dt>
                  <dd className="font-mono break-all">{audit.contentDigest}</dd>
                </div>
              </dl>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
