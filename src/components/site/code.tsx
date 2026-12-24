import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Source text with a copy button. Unhighlighted, so public pages load no highlighter. */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-4 border-b py-1.5 pr-1.5 pl-4">
        <span className="truncate text-sm text-muted-foreground">{label ?? "source"}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => void copy()}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {/* tabIndex: long lines scroll inside this box on narrow screens, so keyboard
          users need to be able to focus it to scroll (axe scrollable-region-focusable). */}
      <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-sm leading-6">
        <code>{code}</code>
      </pre>
    </div>
  );
}
