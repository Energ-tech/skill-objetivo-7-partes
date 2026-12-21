import type { SupabaseClient } from "@supabase/supabase-js";

/** Tipos de coluna: definem formatação na tela, no Excel e no PDF. */
export type ColumnType =
  | "text"
  | "money"
  | "money4" // R$ com 4 casas (custo por km, CPK)
  | "km"
  | "date"
  | "datetime"
  | "number" // inteiro
  | "decimal" // 2 casas
  | "liters"
  | "percent";

export interface ReportColumn {
  key: string;
  label: string;
  type: ColumnType;
  /** Largura relativa sugerida (caracteres). */
  width?: number;
}

export interface ReportFilters {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  vehicleId?: string | null;
  branchId?: string | null;
}

export type ReportRow = Record<string, string | number | null | undefined>;

export interface ReportSummaryItem {
  label: string;
  value: string | number | null;
  type: ColumnType;
}

export interface ReportResult {
  rows: ReportRow[];
  /** Linha de totais (chave da coluna → valor). A 1ª coluna recebe "Total". */
  totals?: ReportRow;
  summary: ReportSummaryItem[];
}

export type ReportGroup = "Custos" | "Pneus" | "Multas" | "Manutenção" | "Abastecimento" | "Checklists";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = SupabaseClient<any, any, any>;

export interface ReportDefinition {
  id: string;
  group: ReportGroup;
  title: string;
  description: string;
  /** false = retrato da situação atual (não depende do período). */
  usesPeriod: boolean;
  columns: ReportColumn[];
  fetch: (db: Db, filters: ReportFilters) => Promise<ReportResult>;
}
