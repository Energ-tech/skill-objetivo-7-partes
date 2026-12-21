import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getBranchOptions } from "@/lib/options";
import { fmtKm, formatPlate } from "@/lib/format";
import { options, vehicleStatusLabels, vehicleTypeLabels } from "@/lib/labels";

export const metadata: Metadata = { title: "Veículos" };
const PAGE_SIZE = 20;

export default async function VehiclesPage({ searchParams }: PageProps<"/app/veiculos">) {
  const session = await requirePermission("vehicles");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const branch = typeof sp.branch === "string" ? sp.branch : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("vehicles")
    .select("id, plate, type, brand, model, year_model, odometer_km, status, fleet_number, branches(name)", { count: "exact" })
    .order("plate")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()]/g, "");
    query = query.or(`plate.ilike.%${safe.replace(/[^A-Za-z0-9]/g, "")}%,brand.ilike.%${safe}%,model.ilike.%${safe}%,fleet_number.ilike.%${safe}%`);
  }
  if (type) query = query.eq("type", type);
  if (status) query = query.eq("status", status);
  if (branch) query = query.eq("branch_id", branch);

  const [{ data: rows, count }, { data: summary }, branches] = await Promise.all([
    query,
    supabase.from("vehicles").select("status"),
    getBranchOptions(),
  ]);

  const totals = { total: summary?.length ?? 0, active: 0, maintenance: 0, inactive: 0 };
  for (const v of summary ?? []) {
    if (v.status === "active") totals.active++;
    else if (v.status === "maintenance") totals.maintenance++;
    else totals.inactive++;
  }
  const hasFilters = !!(q || type || status || branch);

  return (
    <>
      <PageHeader
        title="Veículos"
        description="Cadastro completo da frota, documentação, composições e histórico de utilização."
        actions={
          can(session, "vehicles", "create") && (
            <ButtonLink href="/app/veiculos/novo">
              <Plus /> Novo veículo
            </ButtonLink>
          )
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total da frota" value={totals.total} icon={Truck} />
        <StatCard label="Ativos" value={totals.active} tone="success" href="/app/veiculos?status=active" />
        <StatCard label="Em manutenção" value={totals.maintenance} tone="warning" href="/app/veiculos?status=maintenance" />
        <StatCard label="Inativos / vendidos" value={totals.inactive} />
      </div>
      <Card>
        <FilterBar basePath="/app/veiculos" q={q} placeholder="Placa, marca, modelo ou nº de frota" hasFilters={hasFilters}>
          <FilterSelect name="type" value={type} placeholder="Todos os tipos" options={options(vehicleTypeLabels)} />
          <FilterSelect name="status" value={status} placeholder="Todos os status" options={options(vehicleStatusLabels)} />
          {branches.length > 1 && <FilterSelect name="branch" value={branch} placeholder="Todas as unidades" options={branches} />}
        </FilterBar>
        {!rows || rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={Truck} title="Nenhum veículo encontrado" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={Truck}
              title="Cadastre o primeiro veículo da frota"
              description="Comece pelos cavalos mecânicos e caminhões. Depois cadastre as carretas e monte as composições."
              action={
                can(session, "vehicles", "create") && (
                  <ButtonLink href="/app/veiculos/novo">
                    <Plus /> Cadastrar veículo
                  </ButtonLink>
                )
              }
            />
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>Placa</th>
                  <th>Veículo</th>
                  <th>Tipo</th>
                  <th>Unidade</th>
                  <th className="text-right">Quilometragem</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <Link href={`/app/veiculos/${v.id}`} className="inline-flex items-center rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900 hover:border-brand-600 hover:text-brand-700">
                        {formatPlate(v.plate)}
                      </Link>
                      {v.fleet_number && <span className="ml-2 text-xs text-ink-400">#{v.fleet_number}</span>}
                    </td>
                    <td>
                      <Link href={`/app/veiculos/${v.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                        {v.brand} {v.model}
                      </Link>
                      {v.year_model && <span className="ml-1 text-xs text-ink-400">{v.year_model}</span>}
                    </td>
                    <td>{vehicleTypeLabels[v.type]}</td>
                    <td>{(v.branches as unknown as { name: string } | null)?.name ?? "—"}</td>
                    <td className="text-right tabular-nums">{fmtKm(v.odometer_km)}</td>
                    <td>
                      <StatusBadge map={vehicleStatusLabels} value={v.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/app/veiculos" params={{ q, type, status, branch }} />
          </>
        )}
      </Card>
    </>
  );
}
