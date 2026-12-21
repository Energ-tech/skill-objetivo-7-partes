import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  CircleDot,
  ClipboardCheck,
  Eye,
  FileSpreadsheet,
  FileText,
  Fuel,
  Receipt,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions, getVehicleOptions } from "@/lib/options";
import { cn, fmtDate } from "@/lib/format";
import { REPORT_GROUPS, REPORTS, filtersToQuery, getReport, parseFilters, periodPresets, type ReportGroup } from "@/lib/reports";
import { ReportPreview } from "./report-preview";

export const metadata: Metadata = { title: "Relatórios" };

const groupIcons: Record<ReportGroup, LucideIcon> = {
  Custos: Wallet,
  Pneus: CircleDot,
  Multas: Receipt,
  Manutenção: Wrench,
  Abastecimento: Fuel,
  Checklists: ClipboardCheck,
};

export default async function ReportsPage({ searchParams }: PageProps<"/app/relatorios">) {
  await requirePermission("reports");
  const sp = await searchParams;
  const { filters, error } = parseFilters(sp);
  const ver = typeof sp.ver === "string" ? getReport(sp.ver) : undefined;
  const [vehicles, branches] = await Promise.all([getVehicleOptions(), getBranchOptions()]);
  const presets = periodPresets();
  const activePreset = presets.find((p) => p.from === filters.from && p.to === filters.to);

  const keep: Record<string, string> = ver ? { ver: ver.id } : {};
  const exportHref = (id: string, format: "xlsx" | "pdf") => `/api/reports/${id}?${filtersToQuery(filters, { format })}`;
  const viewHref = (id: string) => `/app/relatorios?${filtersToQuery(filters, { ver: id })}#previa`;
  const hasScope = !!(filters.vehicleId || filters.branchId);

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Exporte relatórios gerenciais em Excel e PDF com a identidade da Tubarão Express, ou visualize uma prévia antes de baixar."
        breadcrumbs={[{ label: "Início", href: "/app" }, { label: "Relatórios" }]}
      />

      <Card className="mb-6">
        <form method="get" action="/app/relatorios" className="grid gap-3 border-b border-ink-100 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.6fr_1.2fr_auto] lg:items-end">
          {ver && <input type="hidden" name="ver" value={ver.id} />}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-600">De</span>
            <input type="date" name="from" defaultValue={filters.from} required className="input" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-600">Até</span>
            <input type="date" name="to" defaultValue={filters.to} required className="input" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-600">Veículo</span>
            <select name="vehicle" defaultValue={filters.vehicleId ?? ""} className="input">
              <option value="">Todos os veículos</option>
              {vehicles.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-600">Unidade</span>
            <select name="branch" defaultValue={filters.branchId ?? ""} className="input" disabled={branches.length === 0}>
              <option value="">{branches.length ? "Todas as unidades" : "Nenhuma unidade cadastrada"}</option>
              {branches.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
            <button type="submit" className={buttonClass({ variant: "secondary" }, "flex-1 lg:flex-none")}>
              Aplicar
            </button>
            {(hasScope || !activePreset || activePreset.key !== "mes") && (
              <Link href={ver ? `/app/relatorios?ver=${ver.id}` : "/app/relatorios"} className={buttonClass({ variant: "ghost" })}>
                Limpar
              </Link>
            )}
          </div>
        </form>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <CalendarRange className="size-4 text-ink-400" />
          <span className="mr-1 text-xs font-medium text-ink-500">Atalhos:</span>
          {presets.map((p) => {
            const active = activePreset?.key === p.key;
            return (
              <Link
                key={p.key}
                href={`/app/relatorios?${filtersToQuery({ ...filters, from: p.from, to: p.to }, keep)}`}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active ? "border-ink-900 bg-ink-900 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-50",
                )}
              >
                {p.label}
              </Link>
            );
          })}
          <span className="ml-auto text-xs text-ink-500">
            Período selecionado: <strong className="text-ink-800">{fmtDate(filters.from)} a {fmtDate(filters.to)}</strong>
          </span>
        </div>
        {error && (
          <div className="flex items-center gap-2 border-t border-brand-100 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
            <AlertTriangle className="size-4 shrink-0" />
            {error}. Exibindo o mês atual.
          </div>
        )}
      </Card>

      {ver && <ReportPreview report={ver} filters={filters} exportHref={exportHref} closeHref={`/app/relatorios?${filtersToQuery(filters)}`} />}

      <div className="space-y-8">
        {REPORT_GROUPS.map((group) => {
          const Icon = groupIcons[group];
          const list = REPORTS.filter((r) => r.group === group);
          return (
            <section key={group}>
              <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider text-ink-500">
                <span className="flex size-7 items-center justify-center rounded-lg bg-ink-900 text-white">
                  <Icon className="size-3.5" />
                </span>
                {group}
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {list.map((r) => (
                  <Card key={r.id} className={cn("flex flex-col p-5 transition-shadow hover:shadow-md", ver?.id === r.id && "border-brand-600 ring-2 ring-brand-600/15")}>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-base font-semibold text-ink-900">{r.title}</h3>
                      {r.usesPeriod ? (
                        <Badge tone="neutral" dot={false}>Período</Badge>
                      ) : (
                        <Badge tone="info" dot={false}>Situação atual</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 flex-1 text-sm text-ink-500">{r.description}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link href={viewHref(r.id)} scroll={false} className={buttonClass({ variant: "outline", size: "sm" })}>
                        <Eye /> Visualizar
                      </Link>
                      <a href={exportHref(r.id, "xlsx")} download className={buttonClass({ variant: "secondary", size: "sm" })}>
                        <FileSpreadsheet /> Excel
                      </a>
                      <a href={exportHref(r.id, "pdf")} download className={buttonClass({ variant: "primary", size: "sm" })}>
                        <FileText /> PDF
                      </a>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <p className="mt-8 flex items-center gap-2 text-xs text-ink-400">
        <BarChart3 className="size-3.5" />
        Os relatórios respeitam suas permissões e os dados da sua empresa. Cada exportação é registrada na auditoria.
      </p>
    </>
  );
}
