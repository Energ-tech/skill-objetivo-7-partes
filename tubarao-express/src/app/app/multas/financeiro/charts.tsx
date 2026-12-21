"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const PAID = "#1b1b1f";
const OPEN = "#e30613";
const SINGLE = "#1b1b1f";
const GRID = "#ececee";
const AXIS = "#6b6b75";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export type MonthPoint = { month: string; label: string; paid: number; open: number };
export type RankPoint = { name: string; amount: number; count: number };

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: RankPoint }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const count = payload[0]?.payload?.count;
  return (
    <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-ink-900">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink-700">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-medium tabular-nums text-ink-900">{brl.format(Number(p.value ?? 0))}</span>
        </p>
      ))}
      {typeof count === "number" && <p className="mt-0.5 text-ink-500">{count} {count === 1 ? "multa" : "multas"}</p>}
    </div>
  );
}

export function MonthlyChart({ data }: { data: MonthPoint[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%" maxBarSize={48}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis tickFormatter={(v: number) => compact.format(v)} tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: AXIS }} />
          <Bar dataKey="paid" name="Pago" stackId="a" fill={PAID} stroke="#fff" strokeWidth={1} />
          <Bar dataKey="open" name="Em aberto" stackId="a" fill={OPEN} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RankChart({ data }: { data: RankPoint[] }) {
  const height = Math.max(120, data.length * 34 + 24);
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tickFormatter={(v: number) => compact.format(v)} tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} width={120} />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
          <Bar dataKey="amount" name="Valor autuado" fill={SINGLE} radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
