import { useId, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { scoreMessage } from "./persona-score";

export function PersonaRouter({ compact = false }: { compact?: boolean }) {
  const [text, setText] = useState(
    "I'm stuck on the deploy target and also need the exact schema.",
  );
  const id = useId();
  const scores = useMemo(() => scoreMessage(text), [text]);
  const voice =
    scores.alpha > 0.8
      ? "Abbey — empathetic, scaffolded"
      : scores.alpha < 0.2
        ? "Aviva — concise, unfiltered"
        : "Blend — Aviva's facts, Abbey's voice, mixed by Abi";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Persona router</CardTitle>
        <CardDescription>
          Illustrative keyword-sentiment heuristic. The inspected local router uses deterministic
          rules; this is not evidence of a learned classifier.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Field>
          <FieldLabel htmlFor={id}>Message</FieldLabel>
          <Textarea
            id={id}
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, 600))}
            rows={compact ? 3 : 4}
          />
        </Field>
        <dl className="grid gap-5 sm:grid-cols-3">
          <Meter label="Abbey α" value={scores.alpha} tone="bg-persona-abbey" />
          <Meter label="Aviva 1−α" value={1 - scores.alpha} tone="bg-persona-aviva" />
          <Meter label="Abi blend" value={0.5} tone="bg-persona-abi" />
        </dl>
        <p role="status" className="flex flex-wrap items-baseline gap-x-3 text-base">
          <span className="text-xl font-semibold tabular-nums">α = {scores.alpha.toFixed(2)}</span>
          <span className="text-muted-foreground">{voice}</span>
        </p>
      </CardContent>
    </Card>
  );
}

function Meter({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex flex-col gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-3">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span
            className={cn("block h-full rounded-full", tone)}
            style={{ width: `${Math.round(value * 100)}%` }}
          />
        </span>
        <span className="font-medium tabular-nums">{value.toFixed(2)}</span>
      </dd>
    </div>
  );
}
