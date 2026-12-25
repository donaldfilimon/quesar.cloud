"use client";

import { ArrowUpIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type PromptProps = {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onSend: (value: string) => void;
  onFocusChange?: (focused: boolean) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

/** The app's message field: glass, with a round Send at its end. */
export function Prompt({
  id,
  label,
  value,
  onValueChange,
  onSend,
  onFocusChange,
  disabled,
  placeholder,
  className,
}: PromptProps) {
  return (
    <form
      className={cn("prompt glass", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && value.trim()) onSend(value);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        placeholder={placeholder}
        maxLength={400}
        autoComplete="off"
        enterKeyHint="send"
      />
      <button type="submit" disabled={disabled || !value.trim()} aria-label="Send">
        <ArrowUpIcon strokeWidth={2.75} />
      </button>
    </form>
  );
}
