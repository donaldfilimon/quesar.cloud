import type { ComponentProps, ReactNode } from "react";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function PromptInput({ className, ...props }: ComponentProps<"form">) {
  return <form className={cn("flex flex-col gap-3", className)} {...props} />;
}

// `InputGroup` dims itself when anything in it is disabled, including an idle submit button.
const undimmed =
  "has-disabled:[&:not(:has([popover]_:disabled))]:bg-transparent has-disabled:[&:not(:has([popover]_:disabled))]:opacity-100 dark:has-disabled:[&:not(:has([popover]_:disabled))]:bg-input/30";

export function PromptInputTextarea({
  label,
  labelHidden = false,
  hint,
  actions,
  className,
  id = "chat-prompt",
  disabled,
  ...props
}: ComponentProps<"textarea"> & {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  /** Buttons on the field's bottom edge. */
  actions?: ReactNode;
}) {
  return (
    <Field data-disabled={disabled || undefined}>
      <FieldLabel htmlFor={id} className={labelHidden ? "sr-only" : undefined}>
        {label}
      </FieldLabel>
      <InputGroup className={cn("rounded-xl", undimmed)}>
        <InputGroupTextarea
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={cn("min-h-20 px-4 pt-3 text-base md:text-sm", className)}
          disabled={disabled}
          {...props}
        />
        {actions ? (
          <InputGroupAddon align="block-end" className="justify-end gap-2 opacity-100!">
            {actions}
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
    </Field>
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
    <InputGroupButton type="submit" variant="default" size="sm" disabled={disabled || busy}>
      {busy ? <Spinner data-icon="inline-start" /> : null}
      {busy ? "Working…" : children}
    </InputGroupButton>
  );
}
