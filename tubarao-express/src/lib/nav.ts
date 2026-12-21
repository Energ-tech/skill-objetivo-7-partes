import type { AppModule } from "./types";

export type NavIcon =
  | "dashboard" | "truck" | "users" | "tire" | "fine" | "wrench" | "checklist" | "fuel"
  | "report" | "bell" | "settings" | "shield" | "history" | "plug" | "id";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  module: AppModule;
  children?: { href: string; label: string; module?: AppModule }[];
}

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Visão geral",
    items: [
      { href: "/app", label: "Dashboard", icon: "dashboard", module: "dashboard" },
      { href: "/app/alertas", label: "Alertas", icon: "bell", module: "dashboard" },
    ],
  },
  {
    section: "Operação",
    items: [
      {
        href: "/app/veiculos",
        label: "Veículos",
        icon: "truck",
        module: "vehicles",
        children: [
          { href: "/app/veiculos", label: "Frota" },
          { href: "/app/veiculos/composicoes", label: "Composições" },
          { href: "/app/veiculos/documentos", label: "Documentação" },
        ],
      },
      { href: "/app/motoristas", label: "Motoristas", icon: "id", module: "drivers" },
      {
        href: "/app/pneus",
        label: "Pneus",
        icon: "tire",
        module: "tires",
        children: [
          { href: "/app/pneus", label: "Todos os pneus" },
          { href: "/app/pneus/indicadores", label: "Indicadores" },
          { href: "/app/pneus/movimentacoes", label: "Movimentações" },
        ],
      },
      {
        href: "/app/manutencao",
        label: "Manutenção",
        icon: "wrench",
        module: "maintenance",
        children: [
          { href: "/app/manutencao", label: "Ordens de serviço" },
          { href: "/app/manutencao/planos", label: "Preventivas" },
          { href: "/app/manutencao/servicos", label: "Catálogo de serviços" },
        ],
      },
      {
        href: "/app/checklists",
        label: "Checklists",
        icon: "checklist",
        module: "checklists",
        children: [
          { href: "/app/checklists", label: "Realizados" },
          { href: "/app/checklists/novo", label: "Novo checklist" },
          { href: "/app/checklists/modelos", label: "Modelos", module: "checklists" },
        ],
      },
      { href: "/app/abastecimento", label: "Abastecimento", icon: "fuel", module: "fuel" },
      {
        href: "/app/multas",
        label: "Multas",
        icon: "fine",
        module: "fines",
        children: [
          { href: "/app/multas", label: "Todas as multas" },
          { href: "/app/multas/financeiro", label: "Painel financeiro" },
        ],
      },
    ],
  },
  {
    section: "Gestão",
    items: [
      { href: "/app/relatorios", label: "Relatórios", icon: "report", module: "reports" },
      {
        href: "/app/configuracoes",
        label: "Configurações",
        icon: "settings",
        module: "settings",
        children: [
          { href: "/app/configuracoes", label: "Empresa e unidades", module: "settings" },
          { href: "/app/configuracoes/usuarios", label: "Usuários", module: "users" },
          { href: "/app/configuracoes/permissoes", label: "Permissões", module: "users" },
          { href: "/app/configuracoes/auditoria", label: "Auditoria", module: "audit" },
          { href: "/app/configuracoes/integracoes", label: "Integrações", module: "settings" },
        ],
      },
    ],
  },
];
