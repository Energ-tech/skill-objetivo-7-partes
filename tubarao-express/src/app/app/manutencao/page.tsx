import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardList, PackageSearch, Plus, Wallet, Wrench, Cog } from "lucide-react";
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
import { getVehicleOptions } from "@/lib/options";
import { fmtDate, fmtMoney, formatPlate, todayISO } from "@/lib/format";
import { options, workOrderPriorityLabels, workOrderStatusLabels, workOrderTypeLabels } from "@/lib/labels";
import { WO_OPEN_STATUSES } from "./constants";

export const metadata: Metadata = { title: "Ordens de serviço" };
const PAGE_SIZE = 20;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function WorkOrdersPage({ searchParams }: PageProps<"/app/manutencao">) {
  const session = await requirePermission("maintenance");
  const sp = await searchParams;
  const q = str(sp.q);
  const status = str(sp.status);
  const type = str(sp.type);
  const priority = str(sp.priority);
  const vehicle = str(sp.vehicle);
  const from = isDate(str(sp.from)) ? str(sp.from) : "";
  const to = isDate(str(sp.to)) ? str(sp.to) : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const supabase = await createClient();
  let query = supabase
    .from("work_orders")
    .select(
      "id, number, type, priority, status, problem_description, workshop, responsible_name, opened_at, due_at, total_cost, source, vehicles(id, plate, brand, model), responsible:profiles!work_orders_responsible_id_fkey(full_name)",
      { count: "exact" },
    )
    .order("opened_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()*]/g, "");
    const num = /^#?\d+$/.test(safe) ? Number(safe.replace("#", "")) : null;
    query = query.or(
      [num !== null && num < 2_000_000_000 ? `number.eq.${num}` : null, `problem_description.ilike.%${safe}%`, `workshop.ilike.%${safe}%`]
        .filter(Boolean)
        .join(","),
    );
  }
  if (status === "late") query = query.in("status", [...WO_OPEN_STATUSES]).lt("due_at", today);
  else if (status) query = query.eq("status", status);
  if (type) query = query.eq("type", type);
  if (priority) query = query.eq("priority", priority);
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (from) query = query.gte("opened_at", `${from}T00:00:00-03:00`);
  if (to) query = query.lte("opened_at", `${to}T23:59:59-03:00`);

  const [{ data: rows, count, error }, { data: openRows }, { data: monthRows }, { count: totalCount }, vehicles] = await Promise.all([
    query,
    supabase.from("work_orders").select("status, due_at").in("status", [...WO_OPEN_STATUSES]),
    supabase.from("work_orders").select("total_cost").eq("status", "completed").gte("completed_at", `${monthStart}T00:00:00-03:00`),
    supabase.from("work_orders").select("id", { count: "exact", head: true }),
    getVehicleOptions(),
  ]);

  const k = { open: 0, in_progress: 0, waiting_parts: 0, late: 0 };
  for (const w of openRows ?? []) {
    k[w.status as "open" | "in_progress" | "waiting_parts"]++;
    if (w.due_at && w.due_at < today) k.late++;
  }
  const monthCost = (monthRows ?? []).reduce((a, w) => a + Number(w.total_cost), 0);
  const hasFilters = !!(q || status || type || priority || vehicle || from || to);
  const canCreate = can(session, "maintenance", "create");

  return (
    <>
      <PageHeader
        title="Ordens de serviço"
        description="Manutenções corretivas, preventivas e inspeções da frota, com custos de mão de obra e peças."
        actions={
          <>
            <ButtonLink href="/app/manutencao/planos" variant="outline">
              <ClipboardList /> Preventivas
            </ButtonLink>
            {canCreate && (
              <ButtonLink href="/app/manutencao/os/nova">
                <Plus /> Nova OS
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Abertas" value={k.open} icon={Wrench} href="/app/manutencao?status=open" />
        <StatCard label="Em execução" value={k.in_progress} icon={Cog} tone="warning" href="/app/manutencao?status=in_progress" />
        <StatCard label="Aguardando peças" value={k.waiting_parts} icon={PackageSearch} tone="warning" href="/app/manutencao?status=waiting_parts" />
        <StatCard label="Atrasadas" value={k.late} icon={AlertTriangle} tone={k.late ? "danger" : "neutral"} href="/app/manutencao?status=late" />
        <StatCard label="Concluídas no mês" value={monthRows?.length ?? 0} icon={CheckCircle2} tone="success" />
        <StatCard label="Custo no mês" value={fmtMoney(monthCost)} icon={Wallet} hint="OS concluídas no mês" />
      </div>

      <Card>
        <FilterBar basePath="/app/manutencao" q={q} placeholder="Nº da OS, descrição ou oficina" hasFilters={hasFilters}>
          <FilterSelect
            name="status"
            value={status}
            placeholder="Todos os status"
            options={[...options(workOrderStatusLabels), { value: "late", label: "Atrasadas" }]}
          />
          <FilterSelect name="type" value={type} placeholder="Todos os tipos" options={options(workOrderTypeLabels)} />
          <FilterSelect name="priority" value={priority} placeholder="Todas as prioridades" options={options(workOrderPriorityLabels)} />
          <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            De
            <input type="date" name="from" defaultValue={from} className="input w-auto" aria-label="Abertura a partir de" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            até
            <input type="date" name="to" defaultValue={to} className="input w-auto" aria-label="Abertura até" />
          </label>
        </FilterBar>

        {error ? (
          <p className="px-5 py-6 text-sm text-brand-700">Não foi possível carregar as ordens de serviço.</p>
        ) : !rows || rows.length === 0 ? (
          hasFilters || (totalCount ?? 0) > 0 ? (
            <EmptyState icon={Wrench} title="Nenhuma OS encontrada" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={Wrench}
              title="Nenhuma ordem de serviço ainda"
              description="Abra uma OS para registrar uma manutenção corretiva, ou cadastre planos preventivos para receber alertas antes do vencimento."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {canCreate && (
                    <ButtonLink href="/app/manutencao/os/nova">
                      <Plus /> Abrir primeira OS
                    </ButtonLink>
                  )}
                  <ButtonLink href="/app/manutencao/planos" variant="outline">
                    Planos preventivos
                  </ButtonLink>
                </div>
              }
            />
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>OS</th>
                  <th>Veículo</th>
                  <th>Tipo</th>
                  <th>Prioridade</th>
                  <th>Descrição</th>
                  <th>Responsável</th>
                  <th>Abertura</th>
                  <th>Prazo</th>
                  <th className="text-right">Custo total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => {
                  const v = w.vehicles as unknown as { id: string; plate: string; brand: string; model: string } | null;
                  const resp = (w.responsible as unknown as { full_name: string } | null)?.full_name ?? w.responsible_name;
                  const late = (WO_OPEN_STATUSES as readonly string[]).includes(w.status) && w.due_at && w.due_at < today;
                  return (
                    <tr key={w.id}>
                      <td>
                        <Link href={`/app/manutencao/os/${w.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          #{w.number}
                        </Link>
                      </td>
                      <td>
                        {v && (
                          <Link
                            href={`/app/veiculos/${v.id}`}
                            className="inline-flex items-center rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900 hover:border-brand-600 hover:text-brand-700"
                          >
                            {formatPlate(v.plate)}
                          </Link>
                        )}
                      </td>
                      <td>{workOrderTypeLabels[w.type]}</td>
                      <td>
                        <StatusBadge map={workOrderPriorityLabels} value={w.priority} />
                      </td>
                      <td className="max-w-xs">
                        <Link href={`/app/manutencao/os/${w.id}`} className="line-clamp-2 hover:text-brand-700">
                          {w.problem_description}
                        </Link>
                        {w.workshop && <span className="text-xs text-ink-400">{w.workshop}</span>}
                      </td>
                      <td>{resp ?? <span className="text-ink-400">—</span>}</td>
                      <td className="whitespace-nowrap">{fmtDate(w.opened_at)}</td>
                      <td className="whitespace-nowrap">
                        {late ? (
                          <Badge tone="danger">{fmtDate(w.due_at)} · atrasada</Badge>
                        ) : (
                          fmtDate(w.due_at)
                        )}
                      </td>
                      <td className="text-right tabular-nums">{fmtMoney(w.total_cost)}</td>
                      <td>
                        <StatusBadge map={workOrderStatusLabels} value={w.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={count ?? 0}
              basePath="/app/manutencao"
              params={{ q, status, type, priority, vehicle, from, to }}
            />
          </>
        )}
      </Card>
    </>
  );
}
