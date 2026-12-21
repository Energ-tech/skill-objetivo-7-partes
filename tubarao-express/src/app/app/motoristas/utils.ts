import type { Tone } from "@/lib/labels";

export const CNH_CATEGORIES = ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"] as const;

export const onlyDigits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/** Valida CPF pelos dígitos verificadores. */
export function isValidCpf(value: string) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function formatCpf(v: string | null | undefined) {
  const d = onlyDigits(v);
  if (d.length !== 11) return v || "—";
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** CPF parcialmente oculto para listagens (LGPD). */
export function maskCpf(v: string | null | undefined) {
  const d = onlyDigits(v);
  if (d.length !== 11) return v || "—";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function formatPhone(v: string | null | undefined) {
  const d = onlyDigits(v);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return v || "—";
}

/** Situação da CNH em relação a hoje (YYYY-MM-DD). */
export function cnhStatus(expiry: string | null | undefined, today: string): { label: string; tone: Tone; days: number | null } {
  if (!expiry) return { label: "Sem validade", tone: "neutral", days: null };
  const days = Math.round((Date.parse(`${expiry}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (days < 0) return { label: `Vencida há ${-days} dia${days === -1 ? "" : "s"}`, tone: "danger", days };
  if (days === 0) return { label: "Vence hoje", tone: "danger", days };
  if (days <= 30) return { label: `Vence em ${days} dia${days === 1 ? "" : "s"}`, tone: "warning", days };
  return { label: "Válida", tone: "success", days };
}

export function addDaysISO(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
