/** Tipos e utilitários do módulo de checklist (seguros para client e server). */

export type TemplateItem = {
  id: string;
  section: string;
  label: string;
  required: boolean;
  critical: boolean;
};

export type AnswerStatus = "ok" | "nok" | "na";

export type Answer = {
  item_id: string;
  section: string;
  label: string;
  status: AnswerStatus;
  note: string | null;
  critical: boolean;
};

export const answerStatusLabels: Record<AnswerStatus, string> = {
  ok: "OK",
  nok: "Problema",
  na: "N.A.",
};

export const syncStatusLabels: Record<string, [string, "success" | "info" | "warning"]> = {
  online: ["Enviado online", "success"],
  synced: ["Sincronizado (offline)", "info"],
  conflict: ["Conflito anotado", "warning"],
};

/** Agrupa preservando a ordem de primeira ocorrência das seções. */
export function groupBySection<T extends { section: string }>(items: T[]): { section: string; items: T[] }[] {
  const out: { section: string; items: T[] }[] = [];
  const idx = new Map<string, number>();
  for (const it of items) {
    const key = it.section || "Geral";
    let i = idx.get(key);
    if (i === undefined) {
      i = out.length;
      idx.set(key, i);
      out.push({ section: key, items: [] });
    }
    out[i].items.push(it);
  }
  return out;
}
