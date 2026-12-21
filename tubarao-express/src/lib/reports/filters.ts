import { z } from "zod";
import { todayISO } from "@/lib/format";
import type { ReportFilters } from "./types";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s, "Data inválida");
const optionalUuid = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid("Identificador inválido").nullable());

export const reportFiltersSchema = z
  .object({ from: isoDate, to: isoDate, vehicle: optionalUuid, branch: optionalUuid })
  .refine((v) => v.from <= v.to, { message: "A data inicial deve ser anterior ou igual à final", path: ["to"] })
  .refine((v) => monthsBetween(v.from, v.to) <= 60, { message: "Período máximo de 5 anos", path: ["from"] });

export const exportSchema = reportFiltersSchema.and(z.object({ format: z.enum(["xlsx", "pdf"], "Formato inválido (use xlsx ou pdf)") }));

function monthsBetween(a: string, b: string) {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export interface PeriodPreset {
  key: string;
  label: string;
  from: string;
  to: string;
}

/** Atalhos de período calculados a partir de hoje (fuso de São Paulo). */
export function periodPresets(today = todayISO()): PeriodPreset[] {
  const [y, m] = today.split("-").map(Number);
  const back = (n: number) => iso(y, m - n, 1);
  const pm = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return [
    { key: "mes", label: "Mês atual", from: iso(y, m, 1), to: iso(y, m, lastDay(y, m)) },
    { key: "mes-anterior", label: "Mês anterior", from: iso(pm.y, pm.m, 1), to: iso(pm.y, pm.m, lastDay(pm.y, pm.m)) },
    { key: "3m", label: "Últimos 3 meses", from: back(2), to: today },
    { key: "6m", label: "Últimos 6 meses", from: back(5), to: today },
    { key: "12m", label: "Últimos 12 meses", from: back(11), to: today },
    { key: "ano", label: "Ano atual", from: iso(y, 1, 1), to: today },
  ];
}

export function defaultFilters(): ReportFilters {
  const p = periodPresets()[0];
  return { from: p.from, to: p.to, vehicleId: null, branchId: null };
}

/** Lê filtros de searchParams; valores inválidos caem no padrão (mês atual). */
export function parseFilters(sp: Record<string, string | string[] | undefined>): { filters: ReportFilters; error?: string } {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const def = defaultFilters();
  const parsed = reportFiltersSchema.safeParse({
    from: get("from") || def.from,
    to: get("to") || def.to,
    vehicle: get("vehicle"),
    branch: get("branch"),
  });
  if (!parsed.success) return { filters: def, error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  return { filters: { from: v.from, to: v.to, vehicleId: v.vehicle, branchId: v.branch } };
}

export function filtersToQuery(f: ReportFilters, extra: Record<string, string> = {}) {
  const sp = new URLSearchParams();
  sp.set("from", f.from);
  sp.set("to", f.to);
  if (f.vehicleId) sp.set("vehicle", f.vehicleId);
  if (f.branchId) sp.set("branch", f.branchId);
  for (const [k, v] of Object.entries(extra)) sp.set(k, v);
  return sp.toString();
}

/** Início/fim do período como timestamps no fuso de Brasília (fim exclusivo). */
export function periodBounds(f: ReportFilters) {
  const [y, m, d] = f.to.split("-").map(Number);
  return { start: `${f.from}T00:00:00-03:00`, endExclusive: `${iso(y, m, d + 1)}T00:00:00-03:00` };
}

/** Lista de meses (YYYY-MM) do período. */
export function monthsOf(f: ReportFilters) {
  const [y, m] = f.from.split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i <= monthsBetween(f.from, f.to); i++) out.push(iso(y, m + i, 1).slice(0, 7));
  return out;
}
