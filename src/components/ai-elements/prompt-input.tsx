import type { FormEvent, ReactNode, TextareaHTMLAttributes } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function PromptInput({
  className,
  children,
  onSubmit,
  ...props
}: {
  className?: string;
  children: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
} & Omit<React.FormHTMLAttributes<HTMLFormElement>, "onSubmit">) {
  return (
    <form
      onSubmit={onSubmit}
      className={cn("grid gap-3 rounded-xl bg-card p-5 ring-1 ring-border", className)}
      {...props}
    >
      {children}
    </form>
  );
}

export function PromptInputTextarea({
  label,
  hint,
  className,
  id = "chat-prompt",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
}) {
  return (
    <div className="grid gap-2">
      <div>
        <Label htmlFor={id}>{label}</Label>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Textarea id={id} className={cn("min-h-28", className)} {...props} />
    </div>
  );
}

export function PromptInputSubmit({
  disabled,
  busy,
  children = "Send",
}: {
  disabled?: boolean;
  busy?: boolean;
  children?: ReactNode;
}) {
  return (
    <Button type="submit" disabled={disabled || busy}>
      {busy ? "Working…" : children}
    </Button>
  );
}
