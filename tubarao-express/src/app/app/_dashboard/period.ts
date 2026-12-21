import { todayISO } from "@/lib/format";

export const PERIODS = [
  { value: "mes", label: "Este mês" },
  { value: "3m", label: "Últimos 3 meses" },
  { value: "6m", label: "Últimos 6 meses" },
  { value: "12m", label: "Últimos 12 meses" },
  { value: "custom", label: "Personalizado" },
] as const;

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function monthStart(today: string, monthsBack: number) {
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return d.toISOString().slice(0, 10);
}

/** Resolve o período do dashboard a partir dos searchParams. */
export function resolvePeriod(sp: Record<string, string | string[] | undefined>) {
  const today = todayISO();
  const raw = typeof sp.periodo === "string" ? sp.periodo : "mes";
  const period = PERIODS.some((p) => p.value === raw) ? raw : "mes";
  let from = monthStart(today, 0);
  let to = today;
  if (period === "3m") from = monthStart(today, 2);
  if (period === "6m") from = monthStart(today, 5);
  if (period === "12m") from = monthStart(today, 11);
  if (period === "custom") {
    if (isDate(sp.de)) from = sp.de;
    if (isDate(sp.ate)) to = sp.ate;
    if (from > to) [from, to] = [to, from];
    // limite de 36 meses para manter o painel legível
    if (from < monthStart(to, 35)) from = monthStart(to, 35);
  }
  return { period, from, to, label: PERIODS.find((p) => p.value === period)!.label };
}
