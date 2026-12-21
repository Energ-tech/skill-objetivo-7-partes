import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-bar";
import { Pagination } from "@/components/ui/table";
import { ButtonLink } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getVehicleOptions } from "@/lib/options";
import { fmtMoney } from "@/lib/format";
import { tireMovementLabels } from "@/lib/labels";
import { MovementTable, userNames, type MovementRow } from "../movement-table";

export const metadata: Metadata = { title: "Movimentações de pneus" };
const PAGE_SIZE = 30;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export default async function TireMovementsPage({ searchParams }: PageProps<"/app/pneus/movimentacoes">) {
  await requirePermission("tires");
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const type = get("type");
  const vehicle = get("vehicle");
  const from = isDate(get("from")) ? get("from") : "";
  const to = isDate(get("to")) ? get("to") : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("tire_movements")
    .select(
      "id, tire_id, type, from_position, to_position, from_vehicle_id, to_vehicle_id, vehicle_odometer, km_run, cost, provider, notes, moved_at, created_by, tires(serial_number, fire_number), from_vehicle:vehicles!tire_movements_from_vehicle_id_fkey(plate), to_vehicle:vehicles!tire_movements_to_vehicle_id_fkey(plate)",
      { count: "exact" },
    )
    .order("moved_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (type && type in tireMovementLabels) query = query.eq("type", type);
  if (vehicle && /^[0-9a-f-]{36}$/i.test(vehicle)) query = query.or(`from_vehicle_id.eq.${vehicle},to_vehicle_id.eq.${vehicle}`);
  if (from) query = query.gte("moved_at", `${from}T00:00:00-03:00`);
  if (to) query = query.lte("moved_at", `${to}T23:59:59.999-03:00`);

  const [{ data, count }, vehicles] = await Promise.all([query, getVehicleOptions()]);
  const rows = (data ?? []) as unknown as MovementRow[];
  const names = await userNames(rows.map((r) => r.created_by));
  const pageCost = rows.reduce((a, r) => a + Number(r.cost), 0);
  const hasFilters = !!(type || vehicle || from || to);

  return (
    <>
      <PageHeader
        title="Movimentações de pneus"
        description="Histórico completo de aquisições, instalações, remoções, rodízios, recapagens, consertos e descartes."
        breadcrumbs={[{ label: "Pneus", href: "/app/pneus" }, { label: "Movimentações" }]}
      />
      <Card>
        <form method="get" action="/app/pneus/movimentacoes" className="flex flex-wrap items-end gap-2 border-b border-ink-100 p-3">
          <FilterSelect
            name="type"
            value={type}
            placeholder="Todos os tipos"
            options={Object.entries(tireMovementLabels).map(([value, label]) => ({ value, label }))}
          />
          <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          <label className="flex items-center gap-2 text-xs text-ink-600">
            De
            <input type="date" name="from" defaultValue={from} className="input w-auto" />
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-600">
            Até
            <input type="date" name="to" defaultValue={to} className="input w-auto" />
          </label>
          <button type="submit" className="h-9 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white hover:bg-ink-800">
            Filtrar
          </button>
          {hasFilters && (
            <ButtonLink href="/app/pneus/movimentacoes" variant="ghost">
              Limpar
            </ButtonLink>
          )}
        </form>
        {rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={ArrowLeftRight} title="Nenhuma movimentação encontrada" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={ArrowLeftRight}
              title="Nenhuma movimentação registrada"
              description="As movimentações são geradas automaticamente ao cadastrar, instalar, remover, fazer rodízio, recapar, consertar ou descartar pneus."
              action={
                <ButtonLink href="/app/pneus" variant="outline">
                  Ir para pneus
                </ButtonLink>
              }
            />
          )
        ) : (
          <>
            <MovementTable rows={rows} names={names} showTire />
            {pageCost > 0 && (
              <p className="border-t border-ink-100 px-4 py-2 text-right text-xs text-ink-500">
                Custo das movimentações nesta página: <strong className="text-ink-800">{fmtMoney(pageCost)}</strong>
              </p>
            )}
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/app/pneus/movimentacoes" params={{ type, vehicle, from, to }} />
          </>
        )}
      </Card>
    </>
  );
}
