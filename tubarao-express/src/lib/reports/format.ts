import { fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNumber } from "@/lib/format";
import type { ColumnType, ReportDefinition, ReportFilters } from "./types";

/** Formata um valor de relatório para exibição (tela e PDF). */
export function formatCell(type: ColumnType, v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && !["date", "datetime", "text"].includes(type)) return v;
  switch (type) {
    case "money":
      return fmtMoney(v);
    case "money4":
      return `R$ ${fmtNumber(v, 4)}`;
    case "km":
      return fmtKm(v);
    case "date":
      return fmtDate(String(v));
    case "datetime":
      return fmtDateTime(String(v));
    case "number":
      return fmtNumber(v, 0);
    case "decimal":
      return fmtNumber(v, 2);
    case "liters":
      return `${fmtNumber(v, 2)} L`;
    case "percent":
      return `${fmtNumber(Number(v) * 100, 1)}%`;
    default:
      return String(v);
  }
}

export const isNumericType = (t: ColumnType) => !["text", "date", "datetime"].includes(t);

export interface ExportContext {
  report: ReportDefinition;
  filters: ReportFilters;
  vehicleLabel?: string | null;
  branchLabel?: string | null;
  companyName: string;
  issuedAt: Date;
  issuedBy?: string | null;
}

export function periodText(ctx: Pick<ExportContext, "report" | "filters" | "issuedAt">) {
  return ctx.report.usesPeriod
    ? `Período: ${fmtDate(ctx.filters.from)} a ${fmtDate(ctx.filters.to)}`
    : `Situação em ${fmtDateTime(ctx.issuedAt)}`;
}

export function filtersText(ctx: Pick<ExportContext, "vehicleLabel" | "branchLabel">) {
  const parts = [`Veículo: ${ctx.vehicleLabel || "todos"}`, `Unidade: ${ctx.branchLabel || "todas"}`];
  return parts.join("  ·  ");
}

export function fileName(reportId: string, f: ReportFilters, ext: string) {
  return `tubarao-${reportId}-${f.from}_${f.to}.${ext}`;
}
