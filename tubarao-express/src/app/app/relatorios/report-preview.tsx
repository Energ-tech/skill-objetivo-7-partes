import Link from "next/link";
import { FileSpreadsheet, FileText, SearchX, X } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table } from "@/components/ui/table";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { cn, fmtDate } from "@/lib/format";
import { formatCell, isNumericType, type ReportDefinition, type ReportFilters } from "@/lib/reports";

const PREVIEW_LIMIT = 200;

export async function ReportPreview({
  report,
  filters,
  exportHref,
  closeHref,
}: {
  report: ReportDefinition;
  filters: ReportFilters;
  exportHref: (id: string, f: "xlsx" | "pdf") => string;
  closeHref: string;
}) {
  const supabase = await createClient();
  let result: Awaited<ReturnType<ReportDefinition["fetch"]>> | null = null;
  let failed = false;
  try {
    result = await report.fetch(supabase, filters);
  } catch (e) {
    console.error("[reports] prévia", report.id, e);
    failed = true;
  }
  const rows = result?.rows ?? [];
  const shown = rows.slice(0, PREVIEW_LIMIT);

  return (
    <Card id="previa" className="mb-8 scroll-mt-20 overflow-hidden">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-brand-600" />
            {report.title}
          </span>
        }
        description={
          report.usesPeriod
            ? `Prévia · ${fmtDate(filters.from)} a ${fmtDate(filters.to)} · ${rows.length} registro(s)`
            : `Prévia · situação atual · ${rows.length} registro(s)`
        }
        actions={
          <>
            <a href={exportHref(report.id, "xlsx")} download className={buttonClass({ variant: "secondary", size: "sm" })}>
              <FileSpreadsheet /> Excel
            </a>
            <a href={exportHref(report.id, "pdf")} download className={buttonClass({ variant: "primary", size: "sm" })}>
              <FileText /> PDF
            </a>
            <Link href={closeHref} scroll={false} aria-label="Fechar prévia" className={buttonClass({ variant: "ghost", size: "icon" })}>
              <X />
            </Link>
          </>
        }
      />
      {failed ? (
        <EmptyState icon={SearchX} title="Não foi possível carregar a prévia" description="Tente novamente em instantes. Se o problema continuar, contate o suporte." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={report.usesPeriod ? "Nenhum registro no período" : "Nenhum registro encontrado"}
          description={
            report.usesPeriod
              ? "Não há lançamentos para os filtros selecionados. Amplie o período (ex.: últimos 12 meses) ou remova o filtro de veículo/unidade."
              : "Ainda não há cadastros para este relatório com os filtros selecionados."
          }
        />
      ) : (
        <>
          {result!.summary.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-px border-b border-ink-100 bg-ink-100">
              {result!.summary.map((s) => (
                <div key={s.label} className="bg-white px-4 py-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{s.label}</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-ink-950 tabular-nums">{formatCell(s.type, s.value)}</p>
                </div>
              ))}
            </div>
          )}
          <Table>
            <thead>
              <tr>
                {report.columns.map((c) => (
                  <th key={c.key} className={cn(isNumericType(c.type) && "text-right")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i}>
                  {report.columns.map((c, ci) => (
                    <td
                      key={c.key}
                      className={cn(
                        "whitespace-nowrap",
                        isNumericType(c.type) && "text-right tabular-nums",
                        ci === 0 && "font-medium text-ink-900",
                        c.type === "text" && (c.width ?? 0) >= 24 && "max-w-72 truncate",
                      )}
                      title={c.type === "text" ? String(r[c.key] ?? "") : undefined}
                    >
                      {formatCell(c.type, r[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {result!.totals && (
              <tfoot>
                <tr className="bg-ink-900 text-white">
                  {report.columns.map((c, i) => (
                    <td key={c.key} className={cn("whitespace-nowrap px-4 py-2.5 text-sm font-semibold", isNumericType(c.type) && "text-right tabular-nums")}>
                      {i === 0 ? "Total" : result!.totals![c.key] === undefined ? "" : formatCell(c.type, result!.totals![c.key])}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </Table>
          {rows.length > PREVIEW_LIMIT && (
            <p className="border-t border-ink-100 px-4 py-3 text-xs text-ink-500">
              Exibindo as primeiras {PREVIEW_LIMIT} de {rows.length} linhas. Os totais consideram todas as linhas — baixe o Excel ou o PDF para ver o relatório completo.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
