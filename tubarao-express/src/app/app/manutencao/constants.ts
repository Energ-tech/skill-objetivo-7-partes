/** Constantes do módulo de manutenção (compartilhadas entre server e client). */
export const MAINTENANCE_CATEGORIES = [
  "oil", "filters", "brakes", "suspension", "engine", "tires", "electrical", "transmission", "body", "general", "other",
] as const;
export const WO_TYPES = ["preventive", "corrective", "inspection"] as const;
export const WO_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const WO_OPEN_STATUSES = ["open", "in_progress", "waiting_parts"] as const;

export const planDueLabels: Record<string, [string, "success" | "warning" | "danger"]> = {
  ok: ["Em dia", "success"],
  due_soon: ["Próxima", "warning"],
  overdue: ["Vencida", "danger"],
};

/** Catálogo padrão sugerido (sem custos — cada empresa informa os seus). */
export const DEFAULT_CATALOG: { name: string; category: (typeof MAINTENANCE_CATEGORIES)[number]; km: number | null; days: number | null }[] = [
  { name: "Troca de óleo do motor", category: "oil", km: 20000, days: 180 },
  { name: "Troca do filtro de óleo", category: "filters", km: 20000, days: 180 },
  { name: "Troca do filtro de combustível", category: "filters", km: 20000, days: 180 },
  { name: "Troca do filtro de ar", category: "filters", km: 40000, days: 365 },
  { name: "Troca do filtro separador de água", category: "filters", km: 20000, days: 180 },
  { name: "Revisão de freios", category: "brakes", km: 30000, days: 180 },
  { name: "Substituição de lonas / pastilhas de freio", category: "brakes", km: 60000, days: null },
  { name: "Revisão da suspensão", category: "suspension", km: 40000, days: 365 },
  { name: "Alinhamento e balanceamento", category: "tires", km: 20000, days: 180 },
  { name: "Rodízio de pneus", category: "tires", km: 20000, days: null },
  { name: "Revisão geral", category: "general", km: 60000, days: 365 },
  { name: "Troca de óleo do câmbio", category: "transmission", km: 120000, days: 730 },
  { name: "Troca de óleo do diferencial", category: "transmission", km: 120000, days: 730 },
  { name: "Lubrificação / engraxamento", category: "general", km: 10000, days: 30 },
  { name: "Revisão do sistema elétrico", category: "electrical", km: null, days: 180 },
  { name: "Revisão do sistema de arrefecimento", category: "engine", km: 60000, days: 365 },
];
