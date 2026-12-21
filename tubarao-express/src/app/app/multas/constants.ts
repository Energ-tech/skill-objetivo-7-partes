/** Constantes e utilitários do módulo de multas (sem dependência de servidor). */

export const SEVERITY_POINTS: Record<string, number> = { leve: 3, media: 4, grave: 5, gravissima: 7 };

export const AUTHORITIES = [
  "DETRAN-SP", "DETRAN-PR", "DETRAN-SC", "DETRAN-RS", "DETRAN-MG", "DETRAN-RJ", "DETRAN-GO", "DETRAN-MS", "DETRAN-MT",
  "DETRAN-BA", "DETRAN-PE", "DETRAN-ES", "DETRAN-DF", "PRF", "DNIT", "ANTT", "DER", "Prefeitura/Órgão municipal",
];

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

export const PAYMENT_METHODS = ["Boleto", "PIX", "Cartão de crédito", "Débito em conta", "Transferência bancária", "Desconto em folha", "Outro"];

export const chargeLabels: Record<string, string> = { company: "Empresa", driver: "Condutor" };

export const POINTS_ALERT = 20;

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Diferença em dias entre duas datas YYYY-MM-DD (b - a). */
export function diffDays(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

export function addMonths(iso: string, months: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** Data (YYYY-MM-DD) de um timestamp no fuso de São Paulo. */
export function spDate(ts: string) {
  return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export const isISODate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
