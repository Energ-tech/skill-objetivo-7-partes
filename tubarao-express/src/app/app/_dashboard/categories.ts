/** Constantes compartilhadas (server e client) do dashboard. */
export const CATEGORY_COLORS = { fuel: "#1b1b1f", maintenance: "#e30613", tires: "#8e8e98", fines: "#f2a600" } as const;
export const CATEGORY_LABELS = { fuel: "Combustível", maintenance: "Manutenção", tires: "Pneus", fines: "Multas" } as const;
export type CostCategory = keyof typeof CATEGORY_COLORS;

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
};
