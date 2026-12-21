/** Rótulos em português para os enums do banco. */
export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

export const vehicleTypeLabels: Record<string, string> = {
  truck: "Caminhão",
  tractor: "Cavalo mecânico",
  trailer: "Carreta",
  semi_trailer: "Semirreboque",
  implement: "Implemento",
  utility: "Utilitário",
  car: "Automóvel",
  bus: "Ônibus",
  motorcycle: "Motocicleta",
  other: "Outro",
};

export const vehicleStatusLabels: Record<string, [string, Tone]> = {
  active: ["Ativo", "success"],
  maintenance: ["Em manutenção", "warning"],
  inactive: ["Inativo", "neutral"],
  sold: ["Vendido", "neutral"],
};

export const fuelTypeLabels: Record<string, string> = {
  diesel_s10: "Diesel S10",
  diesel_s500: "Diesel S500",
  gasoline: "Gasolina",
  ethanol: "Etanol",
  flex: "Flex",
  gnv: "GNV",
  arla32: "ARLA 32",
  electric: "Elétrico",
  other: "Outro",
};

export const tireStatusLabels: Record<string, [string, Tone]> = {
  stock: ["Em estoque", "info"],
  installed: ["Instalado", "success"],
  maintenance: ["Em conserto", "warning"],
  retreading: ["Em recapagem", "warning"],
  discarded: ["Descartado", "neutral"],
};

export const tireMovementLabels: Record<string, string> = {
  purchase: "Aquisição",
  install: "Instalação",
  remove: "Remoção",
  rotate: "Rodízio",
  send_retread: "Envio para recapagem",
  return_retread: "Retorno da recapagem",
  send_repair: "Envio para conserto",
  return_repair: "Retorno do conserto",
  discard: "Descarte",
  adjustment: "Ajuste",
};

export const finePaymentLabels: Record<string, [string, Tone]> = {
  pending: ["Pendente", "warning"],
  paid: ["Paga", "success"],
  contested: ["Em recurso", "info"],
  cancelled: ["Cancelada", "neutral"],
};

export const fineIndicationLabels: Record<string, [string, Tone]> = {
  not_required: ["Não se aplica", "neutral"],
  pending: ["Indicação pendente", "warning"],
  indicated: ["Condutor indicado", "success"],
  rejected: ["Indicação recusada", "danger"],
};

export const fineSeverityLabels: Record<string, string> = {
  leve: "Leve",
  media: "Média",
  grave: "Grave",
  gravissima: "Gravíssima",
};

export const maintenanceCategoryLabels: Record<string, string> = {
  oil: "Troca de óleo",
  filters: "Filtros",
  brakes: "Freios",
  suspension: "Suspensão",
  engine: "Motor",
  tires: "Pneus",
  electrical: "Elétrica",
  transmission: "Transmissão",
  body: "Carroceria",
  general: "Revisão geral",
  other: "Outros",
};

export const workOrderTypeLabels: Record<string, string> = {
  preventive: "Preventiva",
  corrective: "Corretiva",
  inspection: "Inspeção",
};

export const workOrderStatusLabels: Record<string, [string, Tone]> = {
  open: ["Aberta", "info"],
  in_progress: ["Em execução", "warning"],
  waiting_parts: ["Aguardando peças", "warning"],
  completed: ["Concluída", "success"],
  cancelled: ["Cancelada", "neutral"],
};

export const workOrderPriorityLabels: Record<string, [string, Tone]> = {
  low: ["Baixa", "neutral"],
  medium: ["Média", "info"],
  high: ["Alta", "warning"],
  urgent: ["Urgente", "danger"],
};

export const checklistKindLabels: Record<string, string> = {
  departure: "Saída",
  return: "Retorno",
  custom: "Personalizado",
};

export const fuelFlagLabels: Record<string, string> = {
  odometro_regressivo: "Hodômetro menor que o anterior",
  distancia_elevada: "Distância muito alta desde o último abastecimento",
  litros_acima_tanque: "Litros acima da capacidade do tanque",
  valor_divergente: "Valor total diferente de litros × preço",
  consumo_abaixo_padrao: "Consumo abaixo do padrão do veículo",
  consumo_acima_padrao: "Consumo acima do padrão (possível erro de registro)",
  abastecimento_proximo: "Outro abastecimento em menos de 2 horas",
};

export const severityTone: Record<string, Tone> = { info: "info", warning: "warning", critical: "danger" };

export const options = (m: Record<string, string | [string, Tone]>) =>
  Object.entries(m).map(([value, l]) => ({ value, label: Array.isArray(l) ? l[0] : l }));
