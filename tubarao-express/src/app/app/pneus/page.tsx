import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CircleDot, Gauge, Package, Plus, Wrench, Activity, Truck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { DialogForm } from "@/components/ui/dialog-form";
import { Input, Select } from "@/components/ui/form";
import { requirePermission, can, type Session } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getVehicleOptions } from "@/lib/options";
import { fmtKm, fmtNumber, formatPlate } from "@/lib/format";
import { tireStatusLabels, vehicleStatusLabels, vehicleTypeLabels } from "@/lib/labels";
import { installTireAtPosition } from "./actions";
import { PositionChip, TreadBar, VehiclePos, fmtCpk, type TireStat } from "./tire-ui";

export const metadata: Metadata = { title: "Pneus" };
const PAGE_SIZE = 25;

const STATUS_OPTIONS = [
  ...Object.entries(tireStatusLabels).map(([value, [label]]) => ({ value, label })),
  { value: "service", label: "Em conserto ou recapagem" },
];
const SITUATION_OPTIONS = [
  { value: "near_limit", label: "Próximos do limite de sulco" },
  { value: "irregular", label: "Com desgaste irregular" },
];

export default async function TiresPage({ searchParams }: PageProps<"/app/pneus">) {
  const session = await requirePermission("tires");
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = get("q");
  const status = get("status");
  const vehicle = get("vehicle");
  const brand = get("brand");
  const situation = get("situation");
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("tire_stats")
    .select("*", { count: "exact" })
    .order("serial_number")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()*]/g, "");
    query = query.or(`serial_number.ilike.%${safe}%,fire_number.ilike.%${safe}%,brand.ilike.%${safe}%,model.ilike.%${safe}%`);
  }
  if (status === "service") query = query.in("status", ["maintenance", "retreading"]);
  else if (status) query = query.eq("status", status);
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (brand) query = query.eq("brand", brand);
  if (situation === "near_limit") query = query.eq("near_limit", true).neq("status", "discarded");
  if (situation === "irregular") query = query.eq("irregular_wear", true).neq("status", "discarded");

  const [{ data: rows, count }, { data: summary }, vehicles] = await Promise.all([
    query,
    supabase.from("tire_stats").select("status, brand, near_limit, irregular_wear"),
    getVehicleOptions(),
  ]);

  const totals = { total: 0, stock: 0, installed: 0, service: 0, near: 0, irregular: 0 };
  const brands = new Set<string>();
  for (const t of summary ?? []) {
    brands.add(t.brand);
    if (t.status === "discarded") continue;
    totals.total++;
    if (t.status === "stock") totals.stock++;
    if (t.status === "installed") totals.installed++;
    if (t.status === "maintenance" || t.status === "retreading") totals.service++;
    if (t.near_limit) totals.near++;
    if (t.irregular_wear) totals.irregular++;
  }
  const hasFilters = !!(q || status || vehicle || brand || situation);
  const canCreate = can(session, "tires", "create");
  const list = (rows ?? []) as TireStat[];

  return (
    <>
      <PageHeader
        title="Pneus"
        description="Controle individual de pneus: estoque, instalação por posição, rodízios, recapagens, inspeções de sulco e CPK."
        actions={
          <>
            <ButtonLink href="/app/pneus/indicadores" variant="outline">
              <Activity /> Indicadores
            </ButtonLink>
            {canCreate && (
              <ButtonLink href="/app/pneus/novo">
                <Plus /> Novo pneu
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Pneus ativos" value={totals.total} icon={CircleDot} hint="Exceto descartados" href="/app/pneus" />
        <StatCard label="Em estoque" value={totals.stock} icon={Package} href="/app/pneus?status=stock" />
        <StatCard label="Instalados" value={totals.installed} icon={Truck} tone="success" href="/app/pneus?status=installed" />
        <StatCard label="Conserto / recapagem" value={totals.service} icon={Wrench} tone="warning" href="/app/pneus?status=service" />
        <StatCard label="Próximos do limite" value={totals.near} icon={Gauge} tone="danger" href="/app/pneus?situation=near_limit" />
        <StatCard label="Desgaste irregular" value={totals.irregular} icon={AlertTriangle} tone="warning" href="/app/pneus?situation=irregular" />
      </div>

      {vehicle && <VehicleMap vehicleId={vehicle} session={session} />}

      <Card>
        <FilterBar basePath="/app/pneus" q={q} placeholder="Nº de série, nº de fogo ou marca" hasFilters={hasFilters}>
          <FilterSelect name="status" value={status} placeholder="Todos os status" options={STATUS_OPTIONS} />
          <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          {brands.size > 0 && (
            <FilterSelect name="brand" value={brand} placeholder="Todas as marcas" options={[...brands].sort().map((b) => ({ value: b, label: b }))} />
          )}
          <FilterSelect name="situation" value={situation} placeholder="Qualquer situação" options={SITUATION_OPTIONS} />
        </FilterBar>
        {list.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={CircleDot} title="Nenhum pneu encontrado" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={CircleDot}
              title="Cadastre o primeiro pneu"
              description="Registre os pneus com nº de série, nº de fogo, medida e sulco inicial. Depois instale-os nas posições dos veículos para acompanhar km rodado, CPK e desgaste."
              action={
                canCreate && (
                  <ButtonLink href="/app/pneus/novo">
                    <Plus /> Cadastrar pneu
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
                  <th>Nº de série</th>
                  <th>Nº fogo</th>
                  <th>Marca / modelo</th>
                  <th>Medida</th>
                  <th>Status</th>
                  <th>Veículo / posição</th>
                  <th>Sulco / vida</th>
                  <th className="text-right">Km total</th>
                  <th className="text-right">CPK</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/app/pneus/${t.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                        {t.serial_number}
                      </Link>
                      <div className="mt-0.5 flex gap-1">
                        {t.near_limit && t.status !== "discarded" && <Badge tone="danger">Limite</Badge>}
                        {t.irregular_wear && t.status !== "discarded" && <Badge tone="warning">Irregular</Badge>}
                      </div>
                    </td>
                    <td>{t.fire_number ?? "—"}</td>
                    <td>
                      {t.brand} <span className="text-ink-500">{t.model ?? ""}</span>
                    </td>
                    <td className="whitespace-nowrap">{t.size}</td>
                    <td>
                      <StatusBadge map={tireStatusLabels} value={t.status} />
                    </td>
                    <td>
                      <VehiclePos id={t.vehicle_id} plate={t.vehicle_plate} position={t.position} />
                    </td>
                    <td>
                      <TreadBar pct={t.tread_life_pct} tread={t.current_tread_mm} nearLimit={t.near_limit} compact />
                    </td>
                    <td className="text-right tabular-nums">{fmtKm(t.km_total)}</td>
                    <td className="text-right tabular-nums">{fmtCpk(t.cpk)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/app/pneus" params={{ q, status, vehicle, brand, situation }} />
          </>
        )}
      </Card>
    </>
  );
}

async function VehicleMap({ vehicleId, session }: { vehicleId: string; session: Session }) {
  const supabase = await createClient();
  const [{ data: v }, { data: installed }, { data: stock }] = await Promise.all([
    supabase.from("vehicles").select("id, plate, brand, model, type, status, odometer_km, tire_positions").eq("id", vehicleId).maybeSingle(),
    supabase.from("tire_stats").select("*").eq("vehicle_id", vehicleId).eq("status", "installed"),
    supabase.from("tires").select("id, serial_number, fire_number, brand, size, current_tread_mm").eq("status", "stock").order("serial_number"),
  ]);
  if (!v) return null;
  const positions: string[] = v.tire_positions ?? [];
  const byPos = new Map(((installed ?? []) as TireStat[]).map((t) => [t.position, t]));
  const canInstall = can(session, "tires", "edit") && ["active", "maintenance"].includes(v.status);
  const stockOptions = (stock ?? []).map((t) => ({
    value: t.id,
    label: `${t.serial_number}${t.fire_number ? ` (fogo ${t.fire_number})` : ""} · ${t.brand} ${t.size}${t.current_tread_mm ? ` · ${fmtNumber(t.current_tread_mm, 1)} mm` : ""}`,
  }));
  const empty = positions.filter((p) => !byPos.has(p)).length;

  return (
    <Card className="mb-6">
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Mapa de pneus · <span className="font-mono">{formatPlate(v.plate)}</span>
            <StatusBadge map={vehicleStatusLabels} value={v.status} />
          </span>
        }
        description={`${v.brand} ${v.model} · ${vehicleTypeLabels[v.type] ?? v.type} · ${fmtKm(v.odometer_km)} · ${positions.length} posições, ${empty} vazia(s)`}
        actions={
          <ButtonLink href={`/app/veiculos/${v.id}`} variant="outline" size="sm">
            Ver veículo
          </ButtonLink>
        }
      />
      {positions.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Veículo sem posições de pneus"
          description="Cadastre as posições (ex.: DE, DD, TE1E, TE1I) na edição do veículo para usar o mapa."
          action={
            can(session, "vehicles", "edit") && (
              <ButtonLink href={`/app/veiculos/${v.id}/editar`} variant="outline">
                Editar veículo
              </ButtonLink>
            )
          }
        />
      ) : (
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {positions.map((p) => {
            const t = byPos.get(p);
            return t ? (
              <Link
                key={p}
                href={`/app/pneus/${t.id}`}
                className={`block rounded-xl border bg-white p-3 transition-colors hover:border-ink-400 ${t.near_limit ? "border-brand-300" : "border-ink-200"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <PositionChip>{p}</PositionChip>
                  <span className="flex gap-1">
                    {t.near_limit && <Badge tone="danger">Limite</Badge>}
                    {t.irregular_wear && <Badge tone="warning">Irregular</Badge>}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold text-ink-900">{t.serial_number}</p>
                <p className="text-xs text-ink-500">
                  {t.brand} {t.model ?? ""} · {t.size}
                </p>
                <div className="mt-2">
                  <TreadBar pct={t.tread_life_pct} tread={t.current_tread_mm} nearLimit={t.near_limit} />
                </div>
                <p className="mt-1 text-xs text-ink-500">{fmtKm(t.km_total)} rodados</p>
              </Link>
            ) : (
              <div key={p} className="flex flex-col rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/40 p-3">
                <div className="flex items-center justify-between">
                  <PositionChip>{p}</PositionChip>
                  <Badge tone="danger">Vazia</Badge>
                </div>
                <p className="mt-2 flex-1 text-xs text-ink-600">Nenhum pneu instalado nesta posição.</p>
                {canInstall &&
                  (stockOptions.length > 0 ? (
                    <DialogForm
                      trigger={<><Plus /> Instalar pneu</>}
                      title={`Instalar pneu em ${formatPlate(v.plate)} · ${p}`}
                      description="Escolha um pneu disponível no estoque."
                      action={installTireAtPosition.bind(null, v.id, p)}
                      defaults={{ odometer: Number(v.odometer_km) }}
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      submitLabel="Instalar"
                    >
                      <Select name="tire_id" label="Pneu em estoque" required options={stockOptions} placeholder="Selecione" wrapperClassName="sm:col-span-2" />
                      <Input
                        name="odometer"
                        label="Hodômetro do veículo (km)"
                        type="number"
                        inputMode="decimal"
                        min={Number(v.odometer_km)}
                        required
                        hint={`Atual: ${fmtKm(v.odometer_km)}`}
                      />
                      <Input name="notes" label="Observações" />
                    </DialogForm>
                  ) : (
                    <p className="mt-3 text-xs text-ink-500">
                      Sem pneus em estoque.{" "}
                      {can(session, "tires", "create") && (
                        <Link href="/app/pneus/novo" className="font-medium text-brand-700 hover:underline">
                          Cadastrar pneu
                        </Link>
                      )}
                    </p>
                  ))}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
