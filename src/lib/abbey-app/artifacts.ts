/** The things Abbey makes, with the app's own names and one-line summaries. */
export type Card = { front: string; back: string };
export type Entry = { name: string; planned: string; spent: string };

export type ArtifactSpec = { title: string } & (
  | { kind: "calculator" }
  | { kind: "chart"; labels: string[]; values: string[] }
  | { kind: "table"; columns: string[]; rows: string[][] }
  | { kind: "form"; questions: string[]; answers: string[][] }
  | { kind: "board"; columns: string[]; cards: string[][] }
  | { kind: "checklist"; items: { text: string; done: boolean }[] }
  | { kind: "habits"; habits: { name: string; days: boolean[] }[] }
  | { kind: "counter"; count: number }
  | { kind: "budget"; entries: Entry[] }
  | { kind: "flashcards"; cards: Card[] }
  | { kind: "log"; unit: string; values: number[] }
  | { kind: "sketch"; lines: string[] }
);

export type Kind = ArtifactSpec["kind"];

export const kinds: { kind: Kind; name: string; about: string }[] = [
  {
    kind: "calculator",
    name: "Calculator",
    about: "Add, subtract, multiply, divide and take roots.",
  },
  { kind: "chart", name: "Chart", about: "Type in rows and see them as bars, a line or a pie." },
  { kind: "table", name: "Table", about: "Rows and columns you fill in, with totals." },
  { kind: "form", name: "Form", about: "A few questions, and a list of every answer." },
  { kind: "board", name: "Planning Board", about: "Cards you move between columns." },
  { kind: "checklist", name: "Checklist", about: "Things to check off, with how many are left." },
  { kind: "habits", name: "Habit Tracker", about: "A week of days to mark for each habit." },
  { kind: "counter", name: "Counter", about: "Count anything, a tap at a time." },
  { kind: "budget", name: "Budget", about: "What you planned, what you spent and what’s left." },
  { kind: "flashcards", name: "Flashcards", about: "Cards to turn over until you know them all." },
  { kind: "log", name: "Progress Log", about: "A number each day, drawn as a line." },
  { kind: "sketch", name: "Sketchpad", about: "Draw freehand or with Apple Pencil." },
];

/** The three that need the app itself. */
export const appOnlyKinds = [
  { name: "Workflow", about: "Notes you link, and AI steps that work on them." },
  { name: "Canvas Design", about: "App screens and 3D scenes, with the SwiftUI to take with you." },
  { name: "Web Page", about: "A page, small app or game in HTML, with its code beside it." },
];

const week = Array.from({ length: 7 }, () => false);
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

const titled = (text: string) => text.replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase());
const first = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const listed = (text: string | undefined) =>
  (text ?? "")
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map((item) => item.trim().replace(/[.!?]+$/, ""))
    .filter(Boolean)
    .slice(0, 12);

const sampleRows: Record<string, string[][]> = {
  "Item|Cost|Paid By": [
    ["Train", "48", "Sam"],
    ["Hotel", "210", "Ana"],
    ["Dinner", "64.50", "Sam"],
  ],
};

/** A new one of a kind. `items` are its columns, questions, habits or things to do. */
export function start(kind: Kind, title?: string, items: string[] = []): ArtifactSpec {
  const name = title || (kinds.find((one) => one.kind === kind)?.name ?? "Untitled");
  switch (kind) {
    case "calculator":
      return { kind, title: name };
    case "chart": {
      const labels = items.length ? items.slice(0, 6) : months;
      return { kind, title: name, labels, values: labels.map(() => "") };
    }
    case "table": {
      const columns = items.length ? items.slice(0, 5).map(titled) : ["Item", "Amount", "Notes"];
      return {
        kind,
        title: name,
        columns,
        rows: sampleRows[columns.join("|")] ?? [columns.map(() => ""), columns.map(() => "")],
      };
    }
    case "form":
      return {
        kind,
        title: name,
        questions: items.length ? items.slice(0, 5) : ["Your name", "Can you come?"],
        answers: [],
      };
    case "board": {
      const columns = items.length ? items.slice(0, 5).map(titled) : ["To Do", "Doing", "Done"];
      return { kind, title: name, columns, cards: columns.map(() => []) };
    }
    case "checklist":
      return {
        kind,
        title: name,
        items: items.map((text) => ({ text: first(text), done: false })),
      };
    case "habits":
      return {
        kind,
        title: name,
        habits: (items.length ? items : ["Walk", "Read"]).map((habit) => ({
          name: first(habit),
          days: week,
        })),
      };
    case "counter":
      return { kind, title: name, count: 0 };
    case "budget":
      return {
        kind,
        title: name,
        entries: (items.length ? items : ["Food", "Travel"]).map((entry) => ({
          name: first(entry),
          planned: "",
          spent: "",
        })),
      };
    case "flashcards":
      return { kind, title: name, cards: [] };
    case "log":
      return { kind, title: name, unit: "", values: [] };
    case "sketch":
      return { kind, title: name, lines: [] };
  }
}

const spoken: [RegExp, Kind][] = [
  [/\bcalculator\b/i, "calculator"],
  [/\b(?:chart|graph)\b/i, "chart"],
  [/\bbudget\b/i, "budget"],
  [/\bhabits?\b/i, "habits"],
  [/\bflash ?cards?\b/i, "flashcards"],
  [/\b(?:check ?list|to-?do list|shopping list|packing list|list)\b/i, "checklist"],
  [/\bcounter\b/i, "counter"],
  [/\b(?:progress )?log\b/i, "log"],
  [/\b(?:sketch(?:pad)?|drawing pad)\b/i, "sketch"],
  [/\b(?:form|survey|questionnaire)\b/i, "form"],
  [/\btable\b/i, "table"],
  [/\bboard\b/i, "board"],
];

/** Reads "make a table called Trip Costs with columns Item, Cost and Paid by". Null when nothing is asked for. */
export function parseArtifact(message: string): ArtifactSpec | null {
  const ask = message
    .trim()
    .match(
      /^(?:(?:abbey|aviva|abi)[,:]?\s+)?(?:please\s+|can you\s+)?(?:make|create|build)\s+(?:me\s+)?(?:an?\s+)?(.+)$/i,
    )?.[1];
  if (!ask) return null;
  const what = ask.split(/\b(?:called|named|with)\b/i)[0] ?? ask;
  const kind = spoken.find(([word]) => word.test(what))?.[1];
  if (!kind) return null;
  const items = listed(
    ask.match(/\bwith (?:the )?(?:columns?|questions?|items?|habits?)?\s*(.+)$/i)?.[1],
  );
  const name = ask.match(/\b(?:called|named)\s+["“]?(.+?)["”]?(?:\s+with\b.*)?[.!?]*$/i)?.[1];
  const subject = ask.match(
    /\b(?:of|for)\s+(?:an?\s+|the\s+|my\s+)?(.+?)(?:\s+with\b.*)?[.!?]*$/i,
  )?.[1];
  return start(kind, titled(name ?? subject ?? "").slice(0, 48) || undefined, items);
}

/** The plain changes the app can make without a model: adding things and renaming. Null for anything else. */
export function change(spec: ArtifactSpec, words: string): ArtifactSpec | null {
  const text = words.trim();
  const name = text.match(/^(?:rename|call)(?: it| this)?(?: to)?\s+(.+?)[.!?]*$/i)?.[1];
  if (name) return { ...spec, title: name.slice(0, 48) };
  const added = listed(text.match(/^add\s+(.+)$/i)?.[1]).map(first);
  if (!added.length) return null;
  switch (spec.kind) {
    case "checklist":
      return {
        ...spec,
        items: [...spec.items, ...added.map((item) => ({ text: item, done: false }))],
      };
    case "board":
      return {
        ...spec,
        cards: spec.cards.map((column, at) => (at === 0 ? [...column, ...added] : column)),
      };
    case "table":
      return {
        ...spec,
        rows: [
          ...spec.rows.filter((row) => row.some(Boolean)),
          ...added.map((item) => spec.columns.map((_, at) => (at === 0 ? item : ""))),
        ],
      };
    case "habits":
      return {
        ...spec,
        habits: [...spec.habits, ...added.map((habit) => ({ name: habit, days: week }))],
      };
    case "budget":
      return {
        ...spec,
        entries: [
          ...spec.entries,
          ...added.map((entry) => ({ name: entry, planned: "", spent: "" })),
        ],
      };
    case "form":
      return { ...spec, questions: [...spec.questions, ...added] };
    default:
      return null;
  }
}
