import type { AppAction, AppModule, AppRole } from "./types";

export const MODULES: { key: AppModule; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "vehicles", label: "Veículos" },
  { key: "drivers", label: "Motoristas" },
  { key: "tires", label: "Pneus" },
  { key: "fines", label: "Multas" },
  { key: "maintenance", label: "Manutenção" },
  { key: "checklists", label: "Checklists" },
  { key: "fuel", label: "Abastecimento" },
  { key: "reports", label: "Relatórios" },
  { key: "users", label: "Usuários" },
  { key: "settings", label: "Configurações" },
  { key: "audit", label: "Auditoria" },
];

export const ACTIONS: { key: AppAction; label: string }[] = [
  { key: "view", label: "Visualizar" },
  { key: "create", label: "Cadastrar" },
  { key: "edit", label: "Editar" },
  { key: "delete", label: "Excluir" },
];

export const ROLES: { key: AppRole; label: string; description: string }[] = [
  { key: "admin", label: "Administrador", description: "Acesso total, usuários, permissões e configurações." },
  { key: "fleet_manager", label: "Gestor de frota", description: "Gerencia toda a operação da frota e relatórios." },
  { key: "finance", label: "Financeiro", description: "Multas, abastecimentos, custos e relatórios." },
  { key: "mechanic", label: "Mecânico", description: "Ordens de serviço, manutenção e pneus." },
  { key: "driver", label: "Motorista", description: "Checklists e abastecimentos da própria operação." },
  { key: "operator", label: "Operador", description: "Cadastros e lançamentos operacionais do dia a dia." },
];

export const roleLabel = (r: AppRole) => ROLES.find((x) => x.key === r)?.label ?? r;
