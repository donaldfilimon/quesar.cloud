import { useId, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";

/** A labelled set of checkboxes. `max` stops further choices once that many are made. */
export function CheckboxList({
  legend,
  hint,
  options,
  chosen,
  max = Infinity,
  onChange,
  children,
}: {
  legend: string;
  hint: string;
  options: { id: string; label: string }[];
  chosen: string[];
  max?: number;
  onChange: (next: string[]) => void;
  children?: ReactNode;
}) {
  const base = useId();
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      {children}
      <FieldGroup data-slot="checkbox-group" className="gap-3">
        {options.map(({ id, label }) => {
          const checked = chosen.includes(id);
          const disabled = !checked && chosen.length >= max;
          return (
            <Field key={id} orientation="horizontal" data-disabled={disabled || undefined}>
              <Checkbox
                id={`${base}-${id}`}
                checked={checked}
                disabled={disabled}
                onCheckedChange={(next) =>
                  onChange(next === true ? [...chosen, id] : chosen.filter((other) => other !== id))
                }
              />
              <FieldLabel htmlFor={`${base}-${id}`} className="font-normal">
                {label}
              </FieldLabel>
            </Field>
          );
        })}
      </FieldGroup>
      <FieldDescription>{hint}</FieldDescription>
    </FieldSet>
  );
}
