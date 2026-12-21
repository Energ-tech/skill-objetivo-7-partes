"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { fmtMoney, fmtNumber } from "@/lib/format";

export const CATEGORY_COLORS = { fuel: "#257de0", maintenance: "#f47230", tires: "#00b894", fines: "#f2a600" } as const;
export const CATEGORY_LABELS = { fuel: "Combustível", maintenance: "Manutenção", tires: "Pneus", fines: "Multas" } as const;
export type CostCategory = keyof typeof CATEGORY_COLORS;

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
};
const compactMoney = (v: number) =>
  v >= 1_000_000 ? `R$ ${fmtNumber(v / 1_000_000, 1)} mi` : v >= 1000 ? `R$ ${fmtNumber(v / 1000, 0)} mil` : `R$ ${fmtNumber(v, 0)}`;

const axis = { stroke: "#8e8e98", fontSize: 11, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid stroke="#ececee" vertical={false} />;
const tooltipStyle = { borderRadius: 10, border: "1px solid #d9d9dd", fontSize: 12, boxShadow: "0 6px 20px rgb(0 0 0 / .08)" };
const legendStyle = { fontSize: 12, color: "#3f3f46" };

function Empty({ text }: { text: string }) {
  return <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed border-ink-200 text-sm text-ink-500">{text}</div>;
}

export function MonthlyCostsChart({ data, categories }: { data: ({ month: string } & Record<CostCategory, number>)[]; categories: CostCategory[] }) {
  const hasData = data.some((d) => categories.some((c) => d[c] > 0));
  if (!hasData) return <Empty text="Nenhum custo lançado no período." />;
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        {grid}
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} />
        <YAxis tickFormatter={(v) => compactMoney(Number(v))} width={72} {...axis} />
        <Tooltip formatter={(v, n) => [fmtMoney(Number(v)), String(n)]} labelFormatter={(l) => monthLabel(String(l))} contentStyle={tooltipStyle} cursor={{ fill: "#f6f6f7" }} />
        <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
        {categories.map((c, i) => (
          <Bar key={c} dataKey={c} name={CATEGORY_LABELS[c]} stackId="c" fill={CATEGORY_COLORS[c]} stroke="#fff" strokeWidth={1}
            radius={i === categories.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={44} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function VehicleCostsChart({ data }: { data: { plate: string; total: number }[] }) {
  if (data.length === 0) return <Empty text="Nenhum custo por veículo no período." />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 32 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke="#ececee" horizontal={false} />
        <XAxis type="number" tickFormatter={(v) => compactMoney(Number(v))} {...axis} />
        <YAxis type="category" dataKey="plate" width={76} {...axis} tick={{ fontSize: 11, fill: "#3f3f46", fontFamily: "monospace" }} />
        <Tooltip formatter={(v) => [fmtMoney(Number(v)), "Custo"]} contentStyle={tooltipStyle} cursor={{ fill: "#f6f6f7" }} />
        <Bar dataKey="total" name="Custo" fill="#257de0" radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data }: { data: { key: CostCategory; value: number }[] }) {
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <Empty text="Nenhum custo no período." />;
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
      <div className="relative h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="value" nameKey="key" innerRadius={60} outerRadius={92} paddingAngle={1} stroke="#fff" strokeWidth={2}>
              {items.map((d) => (
                <Cell key={d.key} fill={CATEGORY_COLORS[d.key]} />
              ))}
            </Pie>
            <Tooltip formatter={(v, n) => [fmtMoney(Number(v)), CATEGORY_LABELS[n as CostCategory] ?? String(n)]} contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] uppercase tracking-wide text-ink-500">Total</span>
          <span className="font-display text-sm font-bold text-ink-900">{compactMoney(total)}</span>
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {items.map((d) => (
          <li key={d.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink-700">
              <span className="size-2.5 rounded-full" style={{ background: CATEGORY_COLORS[d.key] }} />
              {CATEGORY_LABELS[d.key]}
            </span>
            <span className="tabular-nums text-ink-900">
              {fmtMoney(d.value)} <span className="text-xs text-ink-500">({fmtNumber((d.value / total) * 100, 1)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FuelCharts({ data }: { data: { month: string; liters: number; kml: number | null }[] }) {
  if (!data.some((d) => d.liters > 0)) return <Empty text="Nenhum abastecimento no período." />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <p className="mb-2 text-xs font-semibold text-ink-600">Litros abastecidos por mês</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            {grid}
            <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} />
            <YAxis tickFormatter={(v) => fmtNumber(Number(v))} width={56} {...axis} />
            <Tooltip formatter={(v) => [`${fmtNumber(Number(v), 1)} L`, "Litros"]} labelFormatter={(l) => monthLabel(String(l))} contentStyle={tooltipStyle} cursor={{ fill: "#f6f6f7" }} />
            <Bar dataKey="liters" name="Litros" fill="#257de0" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-ink-600">Consumo médio (km/L)</p>
        {data.some((d) => d.kml !== null) ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              {grid}
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} />
              <YAxis tickFormatter={(v) => fmtNumber(Number(v), 1)} width={40} domain={["auto", "auto"]} {...axis} />
              <Tooltip formatter={(v) => [`${fmtNumber(Number(v), 2)} km/L`, "Consumo"]} labelFormatter={(l) => monthLabel(String(l))} contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="kml" name="km/L" stroke="#f47230" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed border-ink-200 px-4 text-center text-sm text-ink-500">
            O consumo é calculado a partir do segundo abastecimento de cada veículo.
          </div>
        )}
      </div>
    </div>
  );
}

export function WorkOrdersChart({ data }: { data: { month: string; opened: number; completed: number }[] }) {
  if (!data.some((d) => d.opened > 0 || d.completed > 0)) return <Empty text="Nenhuma ordem de serviço no período." />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} />
        <YAxis allowDecimals={false} width={32} {...axis} />
        <Tooltip labelFormatter={(l) => monthLabel(String(l))} contentStyle={tooltipStyle} cursor={{ fill: "#f6f6f7" }} />
        <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
        <Bar dataKey="opened" name="Abertas" fill="#257de0" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="completed" name="Concluídas" fill="#00b894" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

const FINE_STATUS = [
  { key: "paid", label: "Pagas", color: "#16a34a" },
  { key: "pending", label: "Pendentes", color: "#f2a600" },
  { key: "overdue", label: "Vencidas", color: "#e30613" },
  { key: "contested", label: "Em recurso", color: "#257de0" },
] as const;

export function FinesStatusChart({ data }: { data: Record<(typeof FINE_STATUS)[number]["key"], number> }) {
  const rows = FINE_STATUS.map((s) => ({ ...s, value: data[s.key] ?? 0 }));
  if (rows.every((r) => r.value === 0)) return <Empty text="Nenhuma multa com infração no período." />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={rows} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
        {grid}
        <XAxis dataKey="label" {...axis} />
        <YAxis allowDecimals={false} width={32} {...axis} />
        <Tooltip formatter={(v) => [String(v), "Multas"]} contentStyle={tooltipStyle} cursor={{ fill: "#f6f6f7" }} />
        <Bar dataKey="value" name="Multas" radius={[4, 4, 0, 0]} maxBarSize={56} label={{ position: "top", fontSize: 12, fill: "#3f3f46" }}>
          {rows.map((r) => (
            <Cell key={r.key} fill={r.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
