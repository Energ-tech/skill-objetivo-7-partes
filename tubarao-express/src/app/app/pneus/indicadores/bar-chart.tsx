"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Fmt = "money" | "km" | "cpk";
const fmt = (v: number, f: Fmt) => {
  if (f === "money") return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (f === "km") return `${Math.round(v).toLocaleString("pt-BR")} km`;
  return `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
};
const short = (v: number, f: Fmt) => {
  if (f === "cpk") return v.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
};

/** Barras horizontais de uma única série (cor única, rótulos no eixo, tooltip ao passar o mouse). */
export function HBarChart({ data, format, valueLabel }: { data: { label: string; value: number; hint?: string }[]; format: Fmt; valueLabel: string }) {
  const height = Math.max(160, data.length * 36 + 40);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} stroke="#ececee" />
          <XAxis
            type="number"
            tickFormatter={(v: number) => short(v, format)}
            tick={{ fontSize: 11, fill: "#6b6b75" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={140}
            tick={{ fontSize: 11, fill: "#3f3f46" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)}
          />
          <Tooltip
            cursor={{ fill: "rgba(18,18,20,0.04)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { label: string; value: number; hint?: string };
              return (
                <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs shadow-md">
                  <p className="font-semibold text-ink-900">{p.label}</p>
                  <p className="text-ink-700">
                    {valueLabel}: <strong className="tabular-nums">{fmt(p.value, format)}</strong>
                  </p>
                  {p.hint && <p className="text-ink-500">{p.hint}</p>}
                </div>
              );
            }}
          />
          <Bar dataKey="value" fill="#e30613" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
