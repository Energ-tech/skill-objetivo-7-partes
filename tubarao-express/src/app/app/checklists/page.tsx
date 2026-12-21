import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, ClipboardList, Plus, Settings2, Wrench } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDriverOptions, getVehicleOptions } from "@/lib/options";
import { fmtDateTime, fmtKm, formatPlate, todayISO } from "@/lib/format";
import { checklistKindLabels, options } from "@/lib/labels";
import { syncStatusLabels } from "./shared";

export const metadata: Metadata = { title: "Checklists" };
const PAGE_SIZE = 25;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function ChecklistsPage({ searchParams }: PageProps<"/app/checklists">) {
  const session = await requirePermission("checklists");
  const sp = await searchParams;
  const q = str(sp.q);
  const vehicle = str(sp.vehicle);
  const driver = str(sp.driver);
  const kind = str(sp.kind);
  const issues = str(sp.issues);
  const from = isDate(str(sp.from)) ? str(sp.from) : "";
  const to = isDate(str(sp.to)) ? str(sp.to) : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const isDriver = session.profile.role === "driver";
  const uuidRe = /^[0-9a-f-]{36}$/i;

  const supabase = await createClient();
  let query = supabase
    .from("checklists")
    .select(
      "id, performed_at, kind, driver_name, odometer_km, issues_count, has_critical_issue, work_order_id, sync_status, sync_notes, vehicles(id, plate, brand, model), work_orders!checklists_work_order_id_fkey(number)",
      { count: "exact" },
    )
    .order("performed_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("driver_name", `%${q.replace(/[%,()]/g, "")}%`);
  if (vehicle && uuidRe.test(vehicle)) query = query.eq("vehicle_id", vehicle);
  if (driver && uuidRe.test(driver)) query = query.eq("driver_id", driver);
  if (kind && kind in checklistKindLabels) query = query.eq("kind", kind);
  if (issues === "yes") query = query.gt("issues_count", 0);
  if (issues === "critical") query = query.eq("has_critical_issue", true);
  if (issues === "no") query = query.eq("issues_count", 0);
  if (from) query = query.gte("performed_at", `${from}T00:00:00-03:00`);
  if (to) query = query.lte("performed_at", `${to}T23:59:59.999-03:00`);

  const monthStart = `${todayISO().slice(0, 7)}-01T00:00:00-03:00`;
  const [{ data: rows, count }, { data: month }, vehicles, drivers] = await Promise.all([
    query,
    supabase.from("checklists").select("issues_count, work_order_id, sync_status").gte("performed_at", monthStart),
    getVehicleOptions(),
    isDriver ? Promise.resolve([]) : getDriverOptions(),
  ]);

  const kpi = { total: month?.length ?? 0, issues: 0, wos: 0, conflicts: 0 };
  for (const m of month ?? []) {
    if (m.issues_count > 0) kpi.issues++;
    if (m.work_order_id) kpi.wos++;
    if (m.sync_status === "conflict") kpi.conflicts++;
  }
  const hasFilters = !!(q || vehicle || driver || kind || issues || from || to);
  const canCreate = can(session, "checklists", "create");
  const canSeeWo = can(session, "maintenance");

  return (
    <>
      <PageHeader
        title="Checklists"
        description="Inspeções de saída e retorno realizadas pelos motoristas, com abertura automática de OS quando há problemas."
        actions={
          <>
            {canCreate && !isDriver && (
              <ButtonLink href="/app/checklists/modelos" variant="outline">
                <Settings2 /> Modelos
              </ButtonLink>
            )}
            {canCreate && (
              <ButtonLink href="/app/checklists/novo">
                <Plus /> Novo checklist
              </ButtonLink>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Realizados no mês" value={kpi.total} icon={ClipboardCheck} />
        <StatCard label="Com problemas no mês" value={kpi.issues} icon={AlertTriangle} tone={kpi.issues ? "warning" : "neutral"} href="/app/checklists?issues=yes" />
        <StatCard label="OS geradas no mês" value={kpi.wos} icon={Wrench} tone={kpi.wos ? "danger" : "neutral"} />
        <StatCard label="Conflitos de sincronização" value={kpi.conflicts} hint="no mês" />
      </div>
      <Card>
        <FilterBar basePath="/app/checklists" q={q} placeholder="Nome do motorista" hasFilters={hasFilters}>
          <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          {!isDriver && <FilterSelect name="driver" value={driver} placeholder="Todos os motoristas" options={drivers} />}
          <FilterSelect name="kind" value={kind} placeholder="Todos os tipos" options={options(checklistKindLabels)} />
          <FilterSelect
            name="issues"
            value={issues}
            placeholder="Com e sem problemas"
            options={[
              { value: "yes", label: "Com problemas" },
              { value: "critical", label: "Com problema crítico" },
              { value: "no", label: "Sem problemas" },
            ]}
          />
          <label className="flex items-center gap-1 text-xs text-ink-500">
            De <input type="date" name="from" defaultValue={from} className="input w-auto" aria-label="Data inicial" />
          </label>
          <label className="flex items-center gap-1 text-xs text-ink-500">
            até <input type="date" name="to" defaultValue={to} className="input w-auto" aria-label="Data final" />
          </label>
        </FilterBar>
        {!rows || rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={ClipboardList} title="Nenhum checklist encontrado" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={ClipboardCheck}
              title="Nenhum checklist realizado ainda"
              description="Os motoristas preenchem o checklist pelo celular, mesmo sem internet. Problemas apontados abrem ordens de serviço automaticamente."
              action={
                canCreate && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <ButtonLink href="/app/checklists/novo">
                      <Plus /> Realizar checklist
                    </ButtonLink>
                    {!isDriver && (
                      <ButtonLink href="/app/checklists/modelos" variant="outline">
                        <Settings2 /> Configurar modelos
                      </ButtonLink>
                    )}
                  </div>
                )
              }
            />
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>Data / hora</th>
                  <th>Veículo</th>
                  <th>Motorista</th>
                  <th>Tipo</th>
                  <th className="text-right">Hodômetro</th>
                  <th>Problemas</th>
                  <th>OS gerada</th>
                  <th>Sincronização</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const v = c.vehicles as unknown as { id: string; plate: string; brand: string; model: string } | null;
                  const wo = c.work_orders as unknown as { number: number } | null;
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/app/checklists/${c.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {fmtDateTime(c.performed_at)}
                        </Link>
                      </td>
                      <td>
                        {v ? (
                          <span className="inline-flex items-center rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900">
                            {formatPlate(v.plate)}
                          </span>
                        ) : (
                          "—"
                        )}
                        {v && <span className="ml-2 text-xs text-ink-500">{v.brand} {v.model}</span>}
                      </td>
                      <td>{c.driver_name}</td>
                      <td>{checklistKindLabels[c.kind]}</td>
                      <td className="text-right tabular-nums">{fmtKm(c.odometer_km)}</td>
                      <td>
                        {c.issues_count === 0 ? (
                          <Badge tone="success">Sem problemas</Badge>
                        ) : (
                          <Badge tone={c.has_critical_issue ? "danger" : "warning"}>
                            {c.issues_count} {c.issues_count === 1 ? "problema" : "problemas"}
                            {c.has_critical_issue ? " · crítico" : ""}
                          </Badge>
                        )}
                      </td>
                      <td>
                        {c.work_order_id ? (
                          canSeeWo ? (
                            <Link href={`/app/manutencao/os/${c.work_order_id}`} className="text-sm font-medium text-brand-700 hover:underline">
                              OS {wo?.number ? `#${wo.number}` : "aberta"}
                            </Link>
                          ) : (
                            <span className="text-sm text-ink-700">OS {wo?.number ? `#${wo.number}` : "aberta"}</span>
                          )
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                      <td title={c.sync_notes ?? undefined}>
                        <StatusBadge map={syncStatusLabels} value={c.sync_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/app/checklists" params={{ q, vehicle, driver, kind, issues, from, to }} />
          </>
        )}
      </Card>
    </>
  );
}
