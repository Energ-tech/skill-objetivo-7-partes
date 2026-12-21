"use client";

import {
  Bar, BarChart, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from "recharts";

const BRAND = "#e30613";
const INK = "#3f3f46";
const GRID = "#ececee";
const AXIS = { fontSize: 11, fill: "#6b6b75" };

const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v: number, d = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const compactMoney = (v: number) =>
  v >= 1000 ? `R$ ${num(v / 1000, v >= 10000 ? 0 : 1)} mil` : `R$ ${num(v)}`;

const tooltipStyle = {
  contentStyle: { borderRadius: 10, border: "1px solid #d9d9dd", fontSize: 12, boxShadow: "0 4px 16px rgba(0,0,0,.08)" },
  labelStyle: { fontWeight: 600, color: "#121214", marginBottom: 4 },
  cursor: { fill: "rgba(18,18,20,0.04)" },
};

export type MonthPoint = { month: string; spent: number; liters: number };
export type VehiclePoint = { plate: string; kml: number | null; expected: number | null; cpk: number | null };

export function MonthlySpendChart({ data }: { data: MonthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compactMoney} width={72} />
        <Tooltip {...tooltipStyle} formatter={(v) => [money(Number(v)), "Gasto"]} />
        <Bar dataKey="spent" name="Gasto" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MonthlyLitersChart({ data }: { data: MonthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => `${num(Number(v))} L`} width={64} />
        <Tooltip {...tooltipStyle} formatter={(v) => [`${num(Number(v), 1)} L`, "Litros"]} />
        <Bar dataKey="liters" name="Litros" fill={INK} radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ConsumptionChart({ data }: { data: VehiclePoint[] }) {
  const hasExpected = data.some((d) => d.expected);
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, 60 + data.length * 34)}>
      <ComposedChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => num(Number(v), 1)} />
        <YAxis type="category" dataKey="plate" tick={{ ...AXIS, fontFamily: "monospace", fontWeight: 700 }} tickLine={false} axisLine={false} width={78} />
        <Tooltip {...tooltipStyle} formatter={(v, name) => [v === null || v === undefined ? "—" : `${num(Number(v), 2)} km/L`, name]} />
        {hasExpected && <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />}
        <Bar dataKey="kml" name="Consumo real" fill={BRAND} radius={[0, 4, 4, 0]} maxBarSize={22} />
        {hasExpected && <Scatter dataKey="expected" name="Esperado" fill="#121214" shape="diamond" />}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function CostPerKmChart({ data }: { data: VehiclePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, 60 + data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => `R$ ${num(Number(v), 2)}`} />
        <YAxis type="category" dataKey="plate" tick={{ ...AXIS, fontFamily: "monospace", fontWeight: 700 }} tickLine={false} axisLine={false} width={78} />
        <Tooltip {...tooltipStyle} formatter={(v) => [`R$ ${num(Number(v), 3)} por km`, "Custo"]} />
        <Bar dataKey="cpk" name="Custo por km" fill={INK} radius={[0, 4, 4, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
