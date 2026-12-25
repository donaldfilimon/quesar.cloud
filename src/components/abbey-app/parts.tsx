"use client";

import { CheckIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Item } from "@/lib/abbey-app/content";
import { marks } from "@/lib/abbey-app/places";

/** A page's large title. */
export function PageTitle({
  children,
  lead,
  live,
}: {
  children: ReactNode;
  lead?: ReactNode;
  live?: boolean;
}) {
  return (
    <>
      <h2 className="title" tabIndex={-1}>
        {children}
      </h2>
      {lead && (
        <p className="lead" aria-live={live ? "polite" : undefined}>
          {lead}
        </p>
      )}
    </>
  );
}

export function Heading({ children, tag }: { children: ReactNode; tag?: string }) {
  return (
    <h3 className="heading">
      {children}
      {tag && (
        <>
          {" "}
          <Tag>{tag}</Tag>
        </>
      )}
    </h3>
  );
}

/** A small label for something with a catch: which device or server it needs, or that it isn't ready. */
export function Tag({ children }: { children: string }) {
  return (
    <span className="tag" title={marks[children]}>
      {children}
    </span>
  );
}

export function Rows({
  items,
  wide = false,
}: {
  items: readonly (Item & { tag?: string })[];
  wide?: boolean;
}) {
  return (
    <dl className={wide ? "form rows" : "form"}>
      {items.map(({ title, text, tag }) => (
        <div key={title}>
          <dt>
            {title}
            {tag && (
              <>
                {" "}
                <Tag>{tag}</Tag>
              </>
            )}
          </dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

type Pick = { id: string; name: ReactNode; text: ReactNode; off?: boolean };

/** Rows to choose one from. */
export function Picks({
  label,
  name,
  items,
  value,
  onPick,
}: {
  label: string;
  name: string;
  items: readonly Pick[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset className="form picks">
      <legend className="sr-only">{label}</legend>
      {items.map(({ id, name: title, text, off }) => (
        <label key={id} data-off={off || undefined}>
          <input
            type="radio"
            name={name}
            value={id}
            checked={value === id}
            disabled={off}
            onChange={() => onPick(id)}
          />
          <span>
            <b>{title}</b>
            <small>{text}</small>
          </span>
          <CheckIcon />
        </label>
      ))}
    </fieldset>
  );
}

/** A row with a switch at its end. */
export function Switch({
  title,
  text,
  on,
  onChange,
  disabled,
}: {
  title: ReactNode;
  text?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="switch-row" data-off={disabled || undefined}>
      <span>
        <b>{title}</b>
        {text && <small>{text}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i aria-hidden="true" />
    </label>
  );
}

/** A few choices side by side. */
export function Segments<T extends string>({
  label,
  name,
  items,
  value,
  onPick,
}: {
  label: string;
  name: string;
  items: readonly { id: T; name: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <fieldset className="segments">
      <legend className="sr-only">{label}</legend>
      {items.map((item) => (
        <label key={item.id}>
          <input
            type="radio"
            name={name}
            checked={value === item.id}
            onChange={() => onPick(item.id)}
          />
          <span>{item.name}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A field with a button that adds what was typed. Return false to keep the words, with `problem` saying why. */
export function AddField({
  label,
  placeholder,
  action = "Add",
  onAdd,
  problem,
}: {
  label: string;
  placeholder?: string;
  action?: string;
  onAdd: (text: string) => boolean | void;
  problem?: string;
}) {
  const [text, setText] = useState("");
  const id = useId();
  return (
    <form
      className="add"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && onAdd(text.trim()) !== false) setText("");
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={text}
        maxLength={300}
        placeholder={placeholder ?? label}
        autoComplete="off"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-why` : undefined}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit" variant="secondary" className="h-11 rounded-full px-5 text-base">
        {action}
      </Button>
      {problem && (
        <p id={`${id}-why`} role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

/** Buttons in a row, in the app's quiet blue. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="actions">{children}</div>;
}
