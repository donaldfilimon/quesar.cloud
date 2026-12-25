export type Operator = "+" | "−" | "×" | "÷";
export type CalcKey =
  Operator | "=" | "." | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
export type Calc = { shown: string; held: number; op: Operator | null; fresh: boolean };

export const startCalc: Calc = { shown: "0", held: 0, op: null, fresh: true };

const work: Record<Operator, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "−": (a, b) => a - b,
  "×": (a, b) => a * b,
  "÷": (a, b) => a / b,
};

export function press(calc: Calc, key: CalcKey): Calc {
  if (/[\d.]/.test(key)) {
    if (calc.fresh) return { ...calc, shown: key === "." ? "0." : key, fresh: false };
    if ((key === "." && calc.shown.includes(".")) || calc.shown.length >= 12) return calc;
    return { ...calc, shown: calc.shown === "0" && key !== "." ? key : calc.shown + key };
  }
  const now = Number.parseFloat(calc.shown) || 0;
  const op = key === "=" ? null : (key as Operator);
  if (!calc.op || calc.fresh) return { ...calc, held: now, op, fresh: true };
  const result = work[calc.op](calc.held, now);
  return Number.isFinite(result)
    ? { shown: String(Number(result.toPrecision(10))), held: result, op, fresh: true }
    : { ...startCalc, shown: "Can’t divide by 0" };
}

export function squareRoot(calc: Calc): Calc {
  const value = Number(calc.shown);
  if (!Number.isFinite(value)) return calc;
  if (value < 0) return { ...startCalc, shown: "Can’t take that root" };
  return {
    ...calc,
    shown: String(Number(Math.sqrt(value).toPrecision(12))),
    fresh: calc.op === null,
  };
}
