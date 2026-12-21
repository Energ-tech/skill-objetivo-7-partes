import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Droplets, Fuel, Gauge, Plus, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDriverOptions, getVehicleOptions } from "@/lib/options";
import { fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate, todayISO } from "@/lib/format";
import { fuelFlagLabels, fuelTypeLabels, options } from "@/lib/labels";
import { FuelNav } from "./fuel-nav";
import { flagShort } from "./flags";
import { isDriverRole } from "./data";

export const metadata: Metadata = { title: "Abastecimento" };
const PAGE_SIZE = 25;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function FuelPage({ searchParams }: PageProps<"/app/abastecimento">) {
  const session = await requirePermission("fuel");
  const sp = await searchParams;
  const q = str(sp.q);
  const vehicle = str(sp.veiculo);
  const driver = str(sp.motorista);
  const fuel = str(sp.combustivel);
  const de = isDate(str(sp.de)) ? str(sp.de) : "";
  const ate = isDate(str(sp.ate)) ? str(sp.ate) : "";
  const div = str(sp.divergencia);
  const page = Math.max(1, Number(sp.page) || 1);
  const driverRole = isDriverRole(session);

  const supabase = await createClient();
  let query = supabase
    .from("fuel_entries")
    .select(
      "id, fueled_at, odometer_km, liters, price_per_liter, total_amount, km_per_liter, station, city, flags, reviewed, vehicles(plate, brand, model), drivers(name)",
      { count: "exact" },
    )
    .order("fueled_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()*]/g, "");
    query = query.or(`station.ilike.%${safe}%,city.ilike.%${safe}%,invoice_number.ilike.%${safe}%`);
  }
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (driver) query = query.eq("driver_id", driver);
  if (fuel) query = query.eq("fuel_type", fuel);
  if (de) query = query.gte("fueled_at", `${de}T00:00:00-03:00`);
  if (ate) query = query.lte("fueled_at", `${ate}T23:59:59.999-03:00`);
  if (div === "todas" || div === "pendentes") query = query.neq("flags", "{}");
  if (div === "pendentes") query = query.eq("reviewed", false);

  // KPIs do mês corrente (fuso de São Paulo)
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01T00:00:00-03:00`;
  const nextMonth = m === 12 ? `${y + 1}-01-01T00:00:00-03:00` : `${y}-${String(m + 1).padStart(2, "0")}-01T00:00:00-03:00`;

  const [{ data: rows, count }, { data: month }, { count: pending }, vehicles, drivers] = await Promise.all([
    query,
    supabase.from("fuel_entries").select("liters, total_amount, distance_km").gte("fueled_at", monthStart).lt("fueled_at", nextMonth),
    supabase.from("fuel_entries").select("id", { count: "exact", head: true }).neq("flags", "{}").eq("reviewed", false),
    getVehicleOptions(),
    driverRole ? Promise.resolve([]) : getDriverOptions(),
  ]);

  let liters = 0, spent = 0, dist = 0, litersWithDist = 0, spentWithDist = 0;
  for (const f of month ?? []) {
    liters += Number(f.liters);
    spent += Number(f.total_amount);
    if (f.distance_km) {
      dist += Number(f.distance_km);
      litersWithDist += Number(f.liters);
      spentWithDist += Number(f.total_amount);
    }
  }
  const kml = litersWithDist > 0 ? dist / litersWithDist : null;
  const cpk = dist > 0 ? spentWithDist / dist : null;
  const hasFilters = !!(q || vehicle || driver || fuel || de || ate || div);
  const canCreate = can(session, "fuel", "create");
  const monthLabel = `${MONTHS[m - 1]} de ${y}`;

  return (
    <>
      <PageHeader
        title="Abastecimento"
        description="Lançamentos de combustível, consumo por veículo e detecção automática de divergências."
        actions={
          canCreate && (
            <ButtonLink href="/app/abastecimento/novo">
              <Plus /> Novo abastecimento
            </ButtonLink>
          )
        }
      />
      <FuelNav active="lancamentos" />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Litros no mês" value={fmtNumber(liters, 0)} hint={monthLabel} icon={Droplets} />
        <StatCard label="Gasto no mês" value={fmtMoney(spent)} hint={`${month?.length ?? 0} abastecimento(s)`} icon={Wallet} />
        <StatCard label="Consumo médio" value={kml ? `${fmtNumber(kml, 2)} km/L` : "—"} hint="Ponderado por litros" icon={Gauge} />
        <StatCard label="Custo por km" value={cpk ? fmtMoney(cpk) : "—"} hint={dist ? `${fmtKm(dist)} rodados` : "Sem distância apurada"} icon={Fuel} />
        <StatCard
          label="Divergências pendentes"
          value={pending ?? 0}
          hint="Aguardando revisão"
          icon={AlertTriangle}
          tone={pending ? "warning" : "success"}
          href="/app/abastecimento?divergencia=pendentes"
        />
      </div>

      <Card>
        <FilterBar basePath="/app/abastecimento" q={q} placeholder="Posto, cidade ou nº do cupom" hasFilters={hasFilters}>
          <FilterSelect name="veiculo" value={vehicle} placeholder="Todos os veículos" options={vehicles} />
          {!driverRole && <FilterSelect name="motorista" value={driver} placeholder="Todos os motoristas" options={drivers} />}
          <FilterSelect name="combustivel" value={fuel} placeholder="Todos os combustíveis" options={options(fuelTypeLabels)} />
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            De
            <input type="date" name="de" defaultValue={de} className="input w-auto" aria-label="Data inicial" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            até
            <input type="date" name="ate" defaultValue={ate} className="input w-auto" aria-label="Data final" />
          </label>
          <FilterSelect
            name="divergencia"
            value={div}
            placeholder="Todos os lançamentos"
            options={[
              { value: "todas", label: "Somente com divergência" },
              { value: "pendentes", label: "Divergências pendentes" },
            ]}
          />
        </FilterBar>
        {!rows || rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={Fuel} title="Nenhum abastecimento encontrado" description="Ajuste os filtros para ver outros lançamentos." />
          ) : (
            <EmptyState
              icon={Fuel}
              title="Registre o primeiro abastecimento"
              description="Informe sempre o hodômetro: a partir do segundo lançamento de cada veículo o sistema calcula km/L, custo por km e aponta divergências."
              action={
                canCreate && (
                  <ButtonLink href="/app/abastecimento/novo">
                    <Plus /> Lançar abastecimento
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
                  <th>Data / hora</th>
                  <th>Veículo</th>
                  <th>Motorista</th>
                  <th className="text-right">Hodômetro</th>
                  <th className="text-right">Litros</th>
                  <th className="text-right">R$/L</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">km/L</th>
                  <th>Posto</th>
                  <th>Divergências</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const v = f.vehicles as unknown as { plate: string; brand: string; model: string } | null;
                  const flags = (f.flags ?? []) as string[];
                  return (
                    <tr key={f.id}>
                      <td className="whitespace-nowrap">
                        <Link href={`/app/abastecimento/${f.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {fmtDateTime(f.fueled_at)}
                        </Link>
                      </td>
                      <td>
                        <span className="inline-flex items-center rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900">
                          {formatPlate(v?.plate)}
                        </span>
                      </td>
                      <td>{(f.drivers as unknown as { name: string } | null)?.name ?? <span className="text-ink-400">—</span>}</td>
                      <td className="text-right tabular-nums">{fmtKm(f.odometer_km)}</td>
                      <td className="text-right tabular-nums">{fmtNumber(f.liters, 1)}</td>
                      <td className="text-right tabular-nums">{fmtNumber(f.price_per_liter, 3)}</td>
                      <td className="text-right font-medium tabular-nums">{fmtMoney(f.total_amount)}</td>
                      <td className="text-right tabular-nums">{f.km_per_liter ? fmtNumber(f.km_per_liter, 2) : "—"}</td>
                      <td className="max-w-48 truncate" title={[f.station, f.city].filter(Boolean).join(" · ")}>
                        {f.station ?? "—"}
                        {f.city && <span className="block text-xs text-ink-400">{f.city}</span>}
                      </td>
                      <td>
                        {flags.length === 0 ? (
                          <Badge tone="success">OK</Badge>
                        ) : f.reviewed ? (
                          <Badge tone="neutral">Revisado</Badge>
                        ) : (
                          <span title={flags.map((x) => fuelFlagLabels[x] ?? x).join("\n")}>
                            <Badge tone="warning">
                              {flags.length === 1 ? (flagShort[flags[0]] ?? flags[0]) : `${flags.length} divergências`}
                            </Badge>
                          </span>
                        )}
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
              basePath="/app/abastecimento"
              params={{ q, veiculo: vehicle, motorista: driver, combustivel: fuel, de, ate, divergencia: div }}
            />
          </>
        )}
      </Card>
    </>
  );
}
