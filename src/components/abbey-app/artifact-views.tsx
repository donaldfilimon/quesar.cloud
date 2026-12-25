"use client";

import { MinusIcon, PlusIcon, RotateCcwIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { useId, useRef, useState } from "react";
import {
  Artifact,
  ArtifactActions,
  ArtifactContent,
  ArtifactHeader,
  ArtifactTitle,
} from "./elements";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { change, type ArtifactSpec, type Kind } from "@/lib/abbey-app/artifacts";
import { press, squareRoot, startCalc, type CalcKey } from "@/lib/abbey-app/calculator";
import { cn } from "@/lib/utils";
import { useDemo } from "./use-demo";
import { AddField, Segments } from "./parts";

type Of<K extends Kind> = Extract<ArtifactSpec, { kind: K }>;
type View<K extends Kind> = { spec: Of<K>; set: (next: Of<K>) => void };

const field = "h-11 text-base md:text-base";

const number = (text: string) => {
  const value = Number.parseFloat(text.replace(/[^\d.-]/g, ""));
  return Number.isFinite(value) ? value : null;
};

const swap = <T,>(list: T[], at: number, next: T) =>
  list.map((one, other) => (other === at ? next : one));

function Board({ spec, set }: View<"board">) {
  const last = spec.columns.length - 1;
  const move = (from: number, index: number) => {
    const to = from === last ? 0 : from + 1;
    const card = spec.cards[from]?.[index];
    if (card === undefined) return;
    set({
      ...spec,
      cards: spec.cards.map((column, at) =>
        at === from
          ? column.filter((_, other) => other !== index)
          : at === to
            ? [...column, card]
            : column,
      ),
    });
  };
  return (
    <>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${spec.columns.length}, minmax(0, 1fr))` }}
      >
        {spec.columns.map((column, at) => (
          <div key={column} className="min-h-40 rounded-2xl bg-muted p-2">
            <h5 className="mx-1 mb-2 text-[15px] font-semibold">{column}</h5>
            {spec.cards[at]?.map((card, index) => (
              <button
                key={`${card}-${index}`}
                type="button"
                onClick={() => move(at, index)}
                aria-label={`${card}. Move to ${spec.columns[at === last ? 0 : at + 1]}`}
                className="mb-2 block min-h-12 w-full cursor-pointer rounded-lg border bg-card px-2.5 py-2 text-left text-[15px] leading-snug break-words hover:border-ring"
              >
                {card}
              </button>
            ))}
          </div>
        ))}
      </div>
      <AddField
        label="New card"
        onAdd={(card) =>
          set({
            ...spec,
            cards: spec.cards.map((column, at) => (at === 0 ? [...column, card] : column)),
          })
        }
      />
    </>
  );
}

const sample = ["12", "18", "9", "24", "21", "30"];
const slices = [
  "var(--blue)",
  "var(--pink)",
  "var(--teal)",
  "var(--orange)",
  "var(--purple)",
  "var(--green)",
];

function Chart({ spec, set }: View<"chart">) {
  const [shape, setShape] = useState<"bars" | "line" | "pie">("bars");
  const id = useId();
  const amounts = spec.values.map((value) => Math.max(0, number(value) ?? 0));
  const top = Math.max(1, ...amounts);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const grid = { gridTemplateColumns: `repeat(${spec.labels.length}, minmax(0, 1fr))` };
  const x = (at: number) => ((at + 0.5) / amounts.length) * 100;
  const stops = amounts.map((amount, at) => {
    const before = amounts.slice(0, at).reduce((sum, one) => sum + one, 0);
    return `${slices[at % slices.length]} ${(before / (total || 1)) * 100}% ${((before + amount) / (total || 1)) * 100}%`;
  });
  return (
    <>
      <Segments
        label="Shape"
        name={`${id}-shape`}
        items={[
          { id: "bars", name: "Bars" },
          { id: "line", name: "Line" },
          { id: "pie", name: "Pie" },
        ]}
        value={shape}
        onPick={setShape}
      />
      <div
        className="mt-3 h-40"
        role="img"
        aria-label={spec.labels.map((label, at) => `${label} ${amounts[at]}`).join(", ")}
      >
        {shape === "bars" && (
          <div className="grid h-full gap-2 border-b-2 border-foreground" style={grid}>
            {amounts.map((amount, at) => (
              <div key={spec.labels[at]} className="flex flex-col justify-end">
                <div
                  className="rounded-t-md bg-primary transition-[height] motion-reduce:transition-none"
                  style={{ height: `${(amount / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
        )}
        {shape === "line" && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="size-full border-b-2 border-foreground"
          >
            <polyline
              points={amounts.map((amount, at) => `${x(at)},${97 - (amount / top) * 92}`).join(" ")}
              fill="none"
              stroke="var(--blue)"
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {shape === "pie" && (
          <div
            className="mx-auto h-full w-40 rounded-full bg-muted"
            style={total ? { background: `conic-gradient(${stops.join(", ")})` } : undefined}
          />
        )}
      </div>
      <div className="mt-2 grid gap-2" style={grid}>
        {spec.labels.map((label, at) => (
          <label
            key={label}
            htmlFor={`${id}-${at}`}
            className="flex items-center justify-center gap-1 text-center text-[15px]"
          >
            {shape === "pie" && (
              <i
                className="size-2.5 rounded-full"
                style={{ background: slices[at % slices.length] }}
              />
            )}
            {label}
          </label>
        ))}
        {spec.values.map((value, at) => (
          <Input
            key={spec.labels[at]}
            id={`${id}-${at}`}
            inputMode="decimal"
            value={value}
            onChange={(event) =>
              set({ ...spec, values: swap(spec.values, at, event.target.value) })
            }
            className={cn(field, "px-1 text-center")}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="flex-1 basis-52 text-[15px] text-muted-foreground">
          It starts empty, so no number here is made up.
        </p>
        <Button
          type="button"
          variant="secondary"
          className="h-11"
          onClick={() =>
            set({ ...spec, values: spec.labels.map((_, at) => sample[at % sample.length] ?? "") })
          }
        >
          Fill in sample numbers
        </Button>
      </div>
    </>
  );
}

function Table({ spec, set }: View<"table">) {
  const sums = spec.columns.map((_, at) => {
    const filled = spec.rows.map((row) => row[at] ?? "").filter((cell) => cell.trim());
    const all = filled.map((cell) => (/^[^\p{L}]*$/u.test(cell) ? number(cell) : null));
    return filled.length && all.every((value) => value !== null)
      ? all.reduce<number>((sum, value) => sum + (value ?? 0), 0)
      : null;
  });
  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {spec.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-1 pb-2 text-left text-[15px] font-bold break-words"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.rows.map((row, r) => (
            <tr key={r}>
              {spec.columns.map((column, c) => (
                <td key={column} className="p-1">
                  <Input
                    aria-label={`${column}, row ${r + 1}`}
                    value={row[c] ?? ""}
                    onChange={(event) =>
                      set({ ...spec, rows: swap(spec.rows, r, swap(row, c, event.target.value)) })
                    }
                    className={cn(field, "px-2")}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            {sums.map((sum, at) => (
              <td key={spec.columns[at]} className="px-3 pt-2 font-bold">
                {sum !== null ? sum.toFixed(2) : at === 0 ? "Total" : ""}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <Button
        type="button"
        variant="secondary"
        className="mt-3 h-11"
        onClick={() => set({ ...spec, rows: [...spec.rows, spec.columns.map(() => "")] })}
      >
        <PlusIcon /> Add a row
      </Button>
    </>
  );
}

const keys: CalcKey[] = [
  "7",
  "8",
  "9",
  "÷",
  "4",
  "5",
  "6",
  "×",
  "1",
  "2",
  "3",
  "−",
  "0",
  ".",
  "=",
  "+",
];

function Calculator() {
  const [calc, setCalc] = useState(startCalc);
  return (
    <div className="max-w-sm">
      <output className="block overflow-hidden px-1 pb-2 text-right font-mono text-4xl">
        {calc.shown}
      </output>
      <div className="grid grid-cols-4 gap-2">
        {keys.map((key) => (
          <Button
            key={key}
            type="button"
            variant={key === "=" ? "default" : "secondary"}
            className={cn("h-13 text-xl", /[÷×−+]/.test(key) && "bg-accent")}
            onClick={() => setCalc((old) => press(old, key))}
          >
            {key}
          </Button>
        ))}
        <Button
          type="button"
          variant="secondary"
          className="col-span-2 h-12 bg-accent text-xl"
          aria-label="Square root"
          onClick={() => setCalc(squareRoot)}
        >
          √
        </Button>
        <Button
          type="button"
          variant="outline"
          className="col-span-2 h-12 text-base"
          onClick={() => setCalc(startCalc)}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}

function Checklist({ spec, set }: View<"checklist">) {
  const left = spec.items.filter((item) => !item.done).length;
  return (
    <>
      <p className="text-[15px] text-muted-foreground" aria-live="polite">
        {!spec.items.length ? "Nothing on it yet" : left ? `${left} left` : "All done"}
      </p>
      <ul className="checks">
        {spec.items.map((item, at) => (
          <li key={at}>
            <label>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  set({ ...spec, items: swap(spec.items, at, { ...item, done: !item.done }) })
                }
              />
              <span>{item.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <AddField
        label="New item"
        onAdd={(text) => set({ ...spec, items: [...spec.items, { text, done: false }] })}
      />
    </>
  );
}

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function Habits({ spec, set }: View<"habits">) {
  return (
    <>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <th scope="col" className="w-[30%] text-left">
              <span className="sr-only">Habit</span>
            </th>
            {days.map((day) => (
              <th key={day} scope="col" abbr={day} className="pb-1 text-[15px] font-semibold">
                {day.charAt(0)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.habits.map((habit, h) => (
            <tr key={h}>
              <th scope="row" className="pr-2 text-left font-medium break-words">
                {habit.name}
              </th>
              {days.map((day, d) => (
                <td key={day} className="p-0.5">
                  <button
                    type="button"
                    aria-label={`${habit.name}, ${day}`}
                    aria-pressed={habit.days[d]}
                    onClick={() =>
                      set({
                        ...spec,
                        habits: swap(spec.habits, h, {
                          ...habit,
                          days: swap(habit.days, d, !habit.days[d]),
                        }),
                      })
                    }
                    className="day"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <AddField
        label="New habit"
        onAdd={(name) =>
          set({ ...spec, habits: [...spec.habits, { name, days: days.map(() => false) }] })
        }
      />
    </>
  );
}

function Counter({ spec, set }: View<"counter">) {
  const to = (count: number) => set({ ...spec, count });
  return (
    <div className="flex items-center justify-center gap-5 py-2">
      <Button
        type="button"
        variant="secondary"
        className="size-14 rounded-full"
        aria-label="One less"
        onClick={() => to(spec.count - 1)}
      >
        <MinusIcon className="size-6" />
      </Button>
      <output className="min-w-24 text-center text-6xl font-semibold tabular-nums">
        {spec.count}
      </output>
      <Button
        type="button"
        className="size-14 rounded-full"
        aria-label="One more"
        onClick={() => to(spec.count + 1)}
      >
        <PlusIcon className="size-6" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="size-11 rounded-full"
        aria-label="Back to zero"
        onClick={() => to(0)}
      >
        <RotateCcwIcon />
      </Button>
    </div>
  );
}

function Budget({ spec, set }: View<"budget">) {
  const sum = (part: "planned" | "spent") =>
    spec.entries.reduce((total, entry) => total + (number(entry[part]) ?? 0), 0);
  const left = sum("planned") - sum("spent");
  const show = (value: number) => value.toFixed(2);
  return (
    <>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            {["For", "Planned", "Spent", "Left"].map((head) => (
              <th key={head} scope="col" className="px-1 pb-1 text-left text-[15px] font-semibold">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spec.entries.map((entry, at) => (
            <tr key={at}>
              <th scope="row" className="px-1 text-left font-medium break-words">
                {entry.name}
              </th>
              {(["planned", "spent"] as const).map((part) => (
                <td key={part} className="p-1">
                  <Input
                    aria-label={`${entry.name}, ${part}`}
                    inputMode="decimal"
                    value={entry[part]}
                    onChange={(event) =>
                      set({
                        ...spec,
                        entries: swap(spec.entries, at, { ...entry, [part]: event.target.value }),
                      })
                    }
                    className={cn(field, "px-2")}
                  />
                </td>
              ))}
              <td className="px-1 tabular-nums">
                {show((number(entry.planned) ?? 0) - (number(entry.spent) ?? 0))}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold tabular-nums">
            <td className="px-1 pt-2">Total</td>
            <td className="px-3 pt-2">{show(sum("planned"))}</td>
            <td className="px-3 pt-2">{show(sum("spent"))}</td>
            <td className="px-1 pt-2">{show(left)}</td>
          </tr>
        </tfoot>
      </table>
      {left < 0 && <p className="mt-2 font-medium">{show(-left)} over what you planned.</p>}
      <AddField
        label="New line"
        placeholder="Books"
        onAdd={(name) =>
          set({ ...spec, entries: [...spec.entries, { name, planned: "", spent: "" }] })
        }
      />
    </>
  );
}

function Flashcards({ spec, set }: View<"flashcards">) {
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const id = useId();
  const card = spec.cards[at % Math.max(1, spec.cards.length)];
  const next = (know: boolean) => {
    setTurned(false);
    if (know) set({ ...spec, cards: spec.cards.filter((one) => one !== card) });
    else setAt((at + 1) % spec.cards.length);
  };
  return (
    <>
      {card ? (
        <>
          <button
            type="button"
            className="flash"
            aria-live="polite"
            onClick={() => setTurned(!turned)}
          >
            <small>{turned ? "Answer" : "Question, press to turn over"}</small>
            <b>{turned ? card.back : card.front}</b>
          </button>
          <div className="actions">
            <button type="button" className="pill" onClick={() => next(false)}>
              Again later
            </button>
            <button type="button" className="pill" onClick={() => next(true)}>
              I know it
            </button>
            <span className="self-center text-[15px] text-muted-foreground">
              {spec.cards.length} left
            </span>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">
          No cards left. Add one with a question and its answer.
        </p>
      )}
      <form
        className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (!front.trim() || !back.trim()) return;
          set({ ...spec, cards: [...spec.cards, { front: front.trim(), back: back.trim() }] });
          setFront("");
          setBack("");
        }}
      >
        <label htmlFor={`${id}-front`} className="sr-only">
          Question
        </label>
        <Input
          id={`${id}-front`}
          value={front}
          placeholder="Question"
          maxLength={140}
          className={field}
          onChange={(event) => setFront(event.target.value)}
        />
        <label htmlFor={`${id}-back`} className="sr-only">
          Answer
        </label>
        <Input
          id={`${id}-back`}
          value={back}
          placeholder="Answer"
          maxLength={140}
          className={field}
          onChange={(event) => setBack(event.target.value)}
        />
        <Button type="submit" variant="secondary" className="h-11">
          Add card
        </Button>
      </form>
    </>
  );
}

function Log({ spec, set }: View<"log">) {
  const [problem, setProblem] = useState("");
  const { values } = spec;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const y = (value: number) => (high === low ? 50 : 92 - ((value - low) / (high - low)) * 84);
  const x = (at: number) => (values.length === 1 ? 50 : 3 + (at / (values.length - 1)) * 94);
  return (
    <>
      {values.length ? (
        <>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-36 w-full rounded-xl bg-muted"
            role="img"
            aria-label={`Numbers so far: ${values.join(", ")}`}
          >
            {values.length === 1 ? (
              <circle cx="50" cy="50" r="1.5" fill="var(--blue)" />
            ) : (
              <polyline
                points={values.map((value, at) => `${x(at)},${y(value)}`).join(" ")}
                fill="none"
                stroke="var(--blue)"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Day {values.length}: {values.at(-1)}. Lowest {low}, highest {high}.
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">Add today’s number to start the line.</p>
      )}
      <AddField
        label="Today’s number"
        problem={problem}
        onAdd={(text) => {
          const value = number(text);
          setProblem(value === null ? "Type a number, such as 42." : "");
          if (value === null) return false;
          set({ ...spec, values: [...values, value] });
          return true;
        }}
      />
    </>
  );
}

function Form({ spec, set }: View<"form">) {
  const [typed, setTyped] = useState<string[]>([]);
  const id = useId();
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!typed.some((answer) => answer?.trim())) return;
          set({
            ...spec,
            answers: [...spec.answers, spec.questions.map((_, at) => typed[at]?.trim() ?? "")],
          });
          setTyped([]);
        }}
      >
        {spec.questions.map((question, at) => (
          <div key={at} className="mb-3">
            <label htmlFor={`${id}-${at}`} className="mb-1 block font-medium">
              {question}
            </label>
            <Input
              id={`${id}-${at}`}
              value={typed[at] ?? ""}
              maxLength={200}
              className={field}
              onChange={(event) => {
                const next = [...typed];
                next[at] = event.target.value;
                setTyped(next);
              }}
            />
          </div>
        ))}
        <Button type="submit" className="h-11 rounded-full px-5 text-base">
          Save answer
        </Button>
      </form>
      {spec.answers.length > 0 && (
        <>
          <h5 className="mt-4 mb-1 font-semibold">
            {spec.answers.length} {spec.answers.length === 1 ? "answer" : "answers"}
          </h5>
          <ul className="grid gap-1">
            {spec.answers.map((answer, at) => (
              <li key={at} className="rounded-xl bg-muted px-3 py-2">
                {answer.filter(Boolean).join(", ")}
              </li>
            ))}
          </ul>
        </>
      )}
      <AddField
        label="New question"
        onAdd={(question) => set({ ...spec, questions: [...spec.questions, question] })}
      />
    </>
  );
}

function Sketch({ spec, set }: View<"sketch">) {
  const [line, setLine] = useState("");
  const drawing = useRef("");
  const point = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return `${(((event.clientX - box.left) / box.width) * 640).toFixed(1)} ${(((event.clientY - box.top) / box.height) * 360).toFixed(1)}`;
  };
  const end = () => {
    if (drawing.current) set({ ...spec, lines: [...spec.lines, drawing.current] });
    drawing.current = "";
    setLine("");
  };
  return (
    <>
      <svg
        viewBox="0 0 640 360"
        className="sketch"
        role="img"
        aria-label={`Sketch with ${spec.lines.length} ${spec.lines.length === 1 ? "line" : "lines"}. Draw with a finger, a pen or a mouse.`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          drawing.current = `M${point(event)}l.1 0`;
          setLine(drawing.current);
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          drawing.current += `L${point(event)}`;
          setLine(drawing.current);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {[...spec.lines, line].filter(Boolean).map((d, at) => (
          <path key={at} d={d} />
        ))}
      </svg>
      <Button
        type="button"
        variant="secondary"
        className="mt-3 h-11"
        disabled={!spec.lines.length}
        onClick={() => set({ ...spec, lines: [] })}
      >
        Clear
      </Button>
    </>
  );
}

function Body({ spec, set }: { spec: ArtifactSpec; set: (next: ArtifactSpec) => void }) {
  switch (spec.kind) {
    case "board":
      return <Board spec={spec} set={set} />;
    case "chart":
      return <Chart spec={spec} set={set} />;
    case "table":
      return <Table spec={spec} set={set} />;
    case "calculator":
      return <Calculator />;
    case "checklist":
      return <Checklist spec={spec} set={set} />;
    case "habits":
      return <Habits spec={spec} set={set} />;
    case "counter":
      return <Counter spec={spec} set={set} />;
    case "budget":
      return <Budget spec={spec} set={set} />;
    case "flashcards":
      return <Flashcards spec={spec} set={set} />;
    case "log":
      return <Log spec={spec} set={set} />;
    case "form":
      return <Form spec={spec} set={set} />;
    case "sketch":
      return <Sketch spec={spec} set={set} />;
  }
}

/** One thing Abbey made: use it, change it by asking, or go back a version. */
export function ArtifactView({
  id,
  spec,
  onDelete,
}: {
  id: string;
  spec: ArtifactSpec;
  onDelete?: () => void;
}) {
  const { versions: all, saveVersions } = useDemo();
  const versions = all[id] ?? [spec];
  const [asked, setAsked] = useState<ArtifactSpec | null>(null);
  const [problem, setProblem] = useState("");
  const now = versions.at(-1) ?? spec;
  const save = (next: ArtifactSpec[]) => saveVersions(id, next);
  const keep = (next: ArtifactSpec) => save([...versions.slice(-49), next]);
  return (
    <Artifact className="made w-full">
      <ArtifactHeader className="border-0 bg-transparent pb-0">
        <ArtifactTitle className="text-[17px] font-semibold">{(asked ?? now).title}</ArtifactTitle>
        <ArtifactActions>
          {versions.length > 1 && !asked && (
            <Button
              type="button"
              variant="ghost"
              className="h-11 rounded-full px-3"
              onClick={() => save(versions.slice(0, -1))}
            >
              <Undo2Icon /> Undo
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              className="size-11 rounded-full"
              aria-label={`Delete ${now.title}`}
              onClick={onDelete}
            >
              <Trash2Icon />
            </Button>
          )}
        </ArtifactActions>
      </ArtifactHeader>
      <ArtifactContent>
        {/* A change that was asked for is shown first, and only kept on a yes. */}
        <div inert={asked !== null}>
          <Body spec={asked ?? now} set={keep} />
        </div>
        {asked ? (
          <div className="ask-change" role="status">
            <p>This is how it would look.</p>
            <Button
              type="button"
              className="h-11 rounded-full px-5 text-base"
              onClick={() => {
                keep(asked);
                setAsked(null);
              }}
            >
              Keep
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-11 rounded-full px-5 text-base"
              onClick={() => setAsked(null)}
            >
              Don’t keep
            </Button>
          </div>
        ) : (
          <div className="ask-change">
            <AddField
              label="Ask for changes"
              placeholder="Ask for changes: rename it to Saturday"
              action="Ask"
              problem={problem}
              onAdd={(words) => {
                const next = change(now, words);
                setProblem(
                  next
                    ? ""
                    : "The app’s model would do that one. Without a model, this page can rename it or, for lists, add things: “add eggs, bread and tea”.",
                );
                if (!next) return false;
                setAsked(next);
                return true;
              }}
            />
          </div>
        )}
      </ArtifactContent>
    </Artifact>
  );
}
