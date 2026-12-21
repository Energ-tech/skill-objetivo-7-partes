import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CopyPlus, Plus, Power, PowerOff, Trash2, Wrench } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DialogForm } from "@/components/ui/dialog-form";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getVehicleOptions } from "@/lib/options";
import { fmtDate, fmtKm, formatPlate } from "@/lib/format";
import { maintenanceCategoryLabels, options } from "@/lib/labels";
import { InlineAction } from "../_components/inline-action";
import { planDueLabels } from "../constants";
import { BulkFields, PlanFields, type CatalogOpt } from "./plan-fields";
import { applyServiceToVehicles, deletePlan, generateWorkOrderFromPlan, savePlan, setPlanActive } from "../actions";

export const metadata: Metadata = { title: "Manutenção preventiva" };
const PAGE_SIZE = 30;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const ORDER: Record<string, number> = { overdue: 0, due_soon: 1, ok: 2, inactive: 3 };

export default async function PlansPage({ searchParams }: PageProps<"/app/manutencao/planos">) {
  const session = await requirePermission("maintenance");
  const sp = await searchParams;
  const q = str(sp.q);
  const vehicle = str(sp.vehicle);
  const situation = str(sp.situation);
  const category = str(sp.category);
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("maintenance_plans")
    .select("*, vehicles(id, plate, brand, model, odometer_km)")
    .order("name");
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (category) query = query.eq("category", category);
  if (q) query = query.ilike("name", `%${q.replace(/[%,()*]/g, "")}%`);

  const [{ data: plans }, { data: statuses }, { data: catalog }, vehicles, { data: openServices }] = await Promise.all([
    query,
    supabase.from("maintenance_plan_status").select("id, next_due_km, next_due_date, due_status"),
    supabase.from("service_catalog").select("id, name, category, default_interval_km, default_interval_days").eq("active", true).order("name"),
    getVehicleOptions(),
    supabase
      .from("work_order_services")
      .select("plan_id, work_orders!inner(id, number, status)")
      .not("plan_id", "is", null)
      .in("work_orders.status", ["open", "in_progress", "waiting_parts"]),
  ]);

  const statusById = new Map((statuses ?? []).map((s) => [s.id, s]));
  const openWoByPlan = new Map<string, { id: string; number: number }>();
  for (const s of openServices ?? []) {
    const w = s.work_orders as unknown as { id: string; number: number };
    if (s.plan_id && w) openWoByPlan.set(s.plan_id, w);
  }

  const all = (plans ?? []).map((p) => {
    const st = statusById.get(p.id);
    return { ...p, situation: p.active ? (st?.due_status ?? "ok") : "inactive", next_due_km: st?.next_due_km ?? null, next_due_date: st?.next_due_date ?? null };
  });
  const counts = { overdue: 0, due_soon: 0, ok: 0, inactive: 0 } as Record<string, number>;
  for (const p of all) counts[p.situation]++;
  const filtered = all
    .filter((p) => !situation || p.situation === situation)
    .sort((a, b) => ORDER[a.situation] - ORDER[b.situation] || a.name.localeCompare(b.name, "pt-BR"));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters = !!(q || vehicle || situation || category);

  const catalogOpts: CatalogOpt[] = (catalog ?? []).map((c) => ({
    ...c,
    default_interval_km: c.default_interval_km === null ? null : Number(c.default_interval_km),
  }));
  const canCreate = can(session, "maintenance", "create");
  const canEdit = can(session, "maintenance", "edit");
  const canDelete = can(session, "maintenance", "delete");
  const planDefaults = { category: "general", alert_before_km: 1000, alert_before_days: 15, vehicle_id: vehicle || undefined };

  const newPlanButton = (label: string) => (
    <DialogForm trigger={<><Plus /> {label}</>} title="Novo plano preventivo" action={savePlan.bind(null, null)} defaults={planDefaults}>
      <PlanFields vehicles={vehicles} catalog={catalogOpts} />
    </DialogForm>
  );

  return (
    <>
      <PageHeader
        title="Manutenção preventiva"
        description="Planos por quilometragem e/ou tempo. Os alertas são gerados automaticamente quando a manutenção se aproxima ou vence."
        breadcrumbs={[{ label: "Manutenção", href: "/app/manutencao" }, { label: "Preventivas" }]}
        actions={
          canCreate &&
          vehicles.length > 0 && (
            <>
              {catalogOpts.length > 0 && (
                <DialogForm
                  trigger={<><CopyPlus /> Aplicar a vários veículos</>}
                  title="Aplicar serviço a vários veículos"
                  description="Cria um plano preventivo do serviço escolhido para cada veículo selecionado."
                  action={applyServiceToVehicles}
                  defaults={{ alert_before_km: 1000, alert_before_days: 15, use_current: "true" }}
                  variant="outline"
                  submitLabel="Criar planos"
                >
                  <BulkFields vehicles={vehicles} catalog={catalogOpts} />
                </DialogForm>
              )}
              {newPlanButton("Novo plano")}
            </>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Vencidas" value={counts.overdue} tone={counts.overdue ? "danger" : "neutral"} icon={CalendarClock} href="/app/manutencao/planos?situation=overdue" />
        <StatCard label="Próximas" value={counts.due_soon} tone="warning" href="/app/manutencao/planos?situation=due_soon" />
        <StatCard label="Em dia" value={counts.ok} tone="success" href="/app/manutencao/planos?situation=ok" />
        <StatCard label="Inativas" value={counts.inactive} href="/app/manutencao/planos?situation=inactive" />
      </div>

      <Card>
        <FilterBar basePath="/app/manutencao/planos" q={q} placeholder="Nome do serviço" hasFilters={hasFilters}>
          <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          <FilterSelect
            name="situation"
            value={situation}
            placeholder="Todas as situações"
            options={[...options(planDueLabels), { value: "inactive", label: "Inativa" }]}
          />
          <FilterSelect name="category" value={category} placeholder="Todas as categorias" options={options(maintenanceCategoryLabels)} />
        </FilterBar>

        {filtered.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={CalendarClock} title="Nenhum plano encontrado" description="Ajuste os filtros para ver outros resultados." />
          ) : vehicles.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Cadastre veículos primeiro"
              description="Os planos preventivos são definidos por veículo."
              action={can(session, "vehicles", "create") && <ButtonLink href="/app/veiculos/novo">Cadastrar veículo</ButtonLink>}
            />
          ) : (
            <EmptyState
              icon={CalendarClock}
              title="Nenhum plano preventivo cadastrado"
              description={
                catalogOpts.length
                  ? "Crie planos como troca de óleo a cada 20.000 km ou revisão geral anual. Use “Aplicar a vários veículos” para cadastrar a frota inteira de uma vez."
                  : "Comece carregando o catálogo de serviços (troca de óleo, filtros, freios...). Depois crie os planos para cada veículo."
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {!catalogOpts.length && (
                    <ButtonLink href="/app/manutencao/servicos" variant="outline">
                      <Wrench /> Catálogo de serviços
                    </ButtonLink>
                  )}
                  {canCreate && newPlanButton("Criar plano")}
                </div>
              }
            />
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>Veículo</th>
                  <th>Serviço</th>
                  <th>Intervalo</th>
                  <th>Última execução</th>
                  <th>Próximo km</th>
                  <th>Próxima data</th>
                  <th>Situação</th>
                  <th className="text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((p) => {
                  const v = p.vehicles as unknown as { id: string; plate: string; brand: string; model: string; odometer_km: number };
                  const remaining = p.next_due_km !== null ? Number(p.next_due_km) - Number(v.odometer_km) : null;
                  const openWo = openWoByPlan.get(p.id);
                  const [label, tone] = p.situation === "inactive" ? ["Inativa", "neutral" as const] : planDueLabels[p.situation];
                  return (
                    <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                      <td>
                        <Link
                          href={`/app/veiculos/${v.id}`}
                          className="inline-flex items-center rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900 hover:border-brand-600 hover:text-brand-700"
                        >
                          {formatPlate(v.plate)}
                        </Link>
                        <p className="mt-0.5 text-xs text-ink-400">{fmtKm(v.odometer_km)} atuais</p>
                      </td>
                      <td>
                        <p className="font-medium text-ink-900">{p.name}</p>
                        <p className="text-xs text-ink-500">{maintenanceCategoryLabels[p.category]}</p>
                      </td>
                      <td className="whitespace-nowrap text-sm">
                        {[p.interval_km ? fmtKm(p.interval_km) : null, p.interval_days ? `${p.interval_days} dias` : null].filter(Boolean).join(" ou ")}
                      </td>
                      <td className="whitespace-nowrap text-sm">
                        {p.last_done_km !== null ? fmtKm(p.last_done_km) : <span className="text-ink-400">—</span>}
                        {p.last_done_at && <p className="text-xs text-ink-500">{fmtDate(p.last_done_at)}</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        {p.next_due_km !== null ? (
                          <>
                            <span className="tabular-nums">{fmtKm(p.next_due_km)}</span>
                            {remaining !== null && p.active && (
                              <p className={`text-xs ${remaining < 0 ? "font-medium text-brand-700" : "text-ink-500"}`}>
                                {remaining < 0 ? `excedido em ${fmtKm(-remaining)}` : `faltam ${fmtKm(remaining)}`}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {p.next_due_date ? fmtDate(p.next_due_date) : p.interval_days ? <span className="text-xs text-ink-400">sem data base</span> : <span className="text-ink-400">—</span>}
                      </td>
                      <td>
                        <Badge tone={tone}>{label}</Badge>
                      </td>
                      <td className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {openWo ? (
                            <ButtonLink href={`/app/manutencao/os/${openWo.id}`} variant="ghost" size="sm">
                              OS #{openWo.number}
                            </ButtonLink>
                          ) : (
                            canCreate &&
                            p.active && (
                              <InlineAction action={generateWorkOrderFromPlan.bind(null, p.id)} variant={p.situation === "ok" ? "ghost" : "secondary"} size="sm">
                                <Wrench /> Gerar OS
                              </InlineAction>
                            )
                          )}
                          {canEdit && (
                            <DialogForm
                              trigger="Editar"
                              title="Editar plano preventivo"
                              action={savePlan.bind(null, p.id)}
                              defaults={{ ...p, interval_km: p.interval_km === null ? null : Number(p.interval_km), last_done_km: p.last_done_km === null ? null : Number(p.last_done_km), alert_before_km: Number(p.alert_before_km) }}
                              variant="ghost"
                              size="sm"
                            >
                              <PlanFields vehicles={vehicles} catalog={catalogOpts} />
                            </DialogForm>
                          )}
                          {canEdit && (
                            <InlineAction
                              action={setPlanActive.bind(null, p.id, !p.active)}
                              variant="ghost"
                              size="sm"
                              title={p.active ? "Desativar plano" : "Ativar plano"}
                            >
                              {p.active ? <PowerOff /> : <Power />}
                              <span className="sr-only sm:not-sr-only">{p.active ? "Desativar" : "Ativar"}</span>
                            </InlineAction>
                          )}
                          {canDelete && (
                            <ConfirmAction action={deletePlan.bind(null, p.id)} title="Excluir plano preventivo?" description="O histórico de OS já executadas é mantido." confirmLabel="Excluir" variant="ghost">
                              <Trash2 />
                              <span className="sr-only">Excluir</span>
                            </ConfirmAction>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} basePath="/app/manutencao/planos" params={{ q, vehicle, situation, category }} />
          </>
        )}
      </Card>
    </>
  );
}
