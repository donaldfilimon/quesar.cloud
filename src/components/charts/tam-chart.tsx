import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { investor } from "@/lib/mlai/categories/investor";

const data = investor.market.map((row) => ({
  k: row.k,
  value: Number(row.v.replace(/[^\d.]/g, "")),
  label: row.v,
}));

export function TamChart() {
  return (
    <div className="rounded-xl border h-56 p-4 sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => `$${v}B`}
          />
          <YAxis
            type="category"
            dataKey="k"
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            cursor={{ fill: "color-mix(in oklab, var(--foreground) 6%, transparent)" }}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--foreground)",
              fontSize: 12,
            }}
            formatter={(value, _name, item) => {
              const label =
                (item?.payload as { label?: string } | undefined)?.label ??
                `$${String(value ?? "")}B`;
              return [label, "Illustrative design assumption · target"];
            }}
          />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[0, 6, 6, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
