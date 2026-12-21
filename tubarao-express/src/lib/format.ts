import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const num = new Intl.NumberFormat("pt-BR");

export const fmtMoney = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : brl.format(Number(v));

export const fmtNumber = (v: number | string | null | undefined, digits = 0) =>
  v === null || v === undefined || v === ""
    ? "—"
    : new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(v));

export const fmtKm = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : `${num.format(Math.round(Number(v)))} km`;

/** Datas "YYYY-MM-DD" são tratadas como data local (sem fuso). */
export function fmtDate(v: string | Date | null | undefined) {
  if (!v) return "—";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-");
    return `${d}/${m}/${y}`;
  }
  return new Date(v).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function fmtDateTime(v: string | Date | null | undefined) {
  if (!v) return "—";
  return new Date(v).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const normalizePlate = (p: string) => p.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const formatPlate = (p: string | null | undefined) => {
  if (!p) return "—";
  return /^[A-Z]{3}[0-9]{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
};

/** Hoje no fuso de São Paulo, formato YYYY-MM-DD. */
export function todayISO() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Valor para input datetime-local no fuso de São Paulo. */
export function toLocalInput(v?: string | Date | null) {
  const d = v ? new Date(v) : new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}`;
}

/** Converte valor de datetime-local (horário de Brasília) para ISO UTC. */
export function fromLocalInput(v: string) {
  return new Date(`${v}:00-03:00`).toISOString();
}

/** Soma dias a uma data ISO (YYYY-MM-DD). */
export function addDaysISO(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
