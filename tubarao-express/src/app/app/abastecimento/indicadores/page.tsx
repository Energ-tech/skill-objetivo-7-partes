import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CheckCircle2, Droplets, Fuel, Gauge, Route, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-bar";
import { Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getVehicleOptions } from "@/lib/options";
import { fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate, todayISO } from "@/lib/format";
import { FuelNav } from "../fuel-nav";
import { flagShort } from "../flags";
import { ConsumptionChart, CostPerKmChart, MonthlyLitersChart, MonthlySpendChart, type MonthPoint, type VehiclePoint } from "./charts";

export const metadata: Metadata = { title: "Indicadores de abastecimento" };

const PERIODS = [
  { value: "3", label: "Últimos 3 meses" },
  { value: "6", label: "Últimos 6 meses" },
  { value: "12", label: "Últimos 12 meses" },
  { value: "24", label: "Últimos 24 meses" },
];
const MONTH_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);

type VehicleAgg = {
  id: string; plate: string; model: string; expected: number | null;
  entries: number; liters: number; spent: number; dist: number; litersDist: number; spentDist: number;
};

export default async function FuelIndicatorsPage({ searchParams }: PageProps<"/app/abastecimento/indicadores">) {
  const session = await requirePermission("fuel");
  const sp = await searchParams;
  const periodo = typeof sp.periodo === "string" && PERIODS.some((p) => p.value === sp.periodo) ? sp.periodo : "6";
  const vehicle = typeof sp.veiculo === "string" ? sp.veiculo : "";
  const months = Number(periodo);

  // Início do período: 1º dia do mês, (n-1) meses atrás
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const startIdx = y * 12 + (m - 1) - (months - 1);
  const startY = Math.floor(startIdx / 12);
  const startM = (startIdx % 12) + 1;
  const start = `${startY}-${String(startM).padStart(2, "0")}-01T00:00:00-03:00`;

  const supabase = await createClient();
  let q = supabase
    .from("fuel_entries")
    .select("id, vehicle_id, fueled_at, liters, total_amount, distance_km, km_per_liter, flags, reviewed, vehicles(plate, brand, model, expected_km_per_l)")
    .gte("fueled_at", start)
    .order("fueled_at", { ascending: false })
    .limit(10000);
  if (vehicle) q = q.eq("vehicle_id", vehicle);
  const [{ data: entries }, vehicleOptions] = await Promise.all([q, getVehicleOptions()]);
  const rows = entries ?? [];

  // Série mensal (todos os meses do período, mesmo sem lançamentos)
  const monthly = new Map<string, MonthPoint>();
  for (let i = 0; i < months; i++) {
    const idx = startIdx + i;
    const key = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
    monthly.set(key, { month: `${MONTH_ABBR[idx % 12]}/${String(Math.floor(idx / 12)).slice(2)}`, spent: 0, liters: 0 });
  }
  const byVehicle = new Map<string, VehicleAgg>();
  let totLiters = 0, totSpent = 0, totDist = 0, totLitersDist = 0, totSpentDist = 0;
  for (const f of rows) {
    const mp = monthly.get(monthKey(f.fueled_at));
    if (mp) {
      mp.spent += Number(f.total_amount);
      mp.liters += Number(f.liters);
    }
    const v = f.vehicles as unknown as { plate: string; brand: string; model: string; expected_km_per_l: number | null };
    let a = byVehicle.get(f.vehicle_id);
    if (!a) {
      a = { id: f.vehicle_id, plate: formatPlate(v?.plate), model: `${v?.brand ?? ""} ${v?.model ?? ""}`.trim(), expected: v?.expected_km_per_l ? Number(v.expected_km_per_l) : null, entries: 0, liters: 0, spent: 0, dist: 0, litersDist: 0, spentDist: 0 };
      byVehicle.set(f.vehicle_id, a);
    }
    a.entries++;
    a.liters += Number(f.liters);
    a.spent += Number(f.total_amount);
    totLiters += Number(f.liters);
    totSpent += Number(f.total_amount);
    if (f.distance_km) {
      a.dist += Number(f.distance_km);
      a.litersDist += Number(f.liters);
      a.spentDist += Number(f.total_amount);
      totDist += Number(f.distance_km);
      totLitersDist += Number(f.liters);
      totSpentDist += Number(f.total_amount);
    }
  }
  const fleetKml = totLitersDist > 0 ? totDist / totLitersDist : null;
  const fleetCpk = totDist > 0 ? totSpentDist / totDist : null;
  const monthData = [...monthly.values()];

  const ranking = [...byVehicle.values()]
    .map((a) => {
      const kml = a.litersDist > 0 ? a.dist / a.litersDist : null;
      const cpk = a.dist > 0 ? a.spentDist / a.dist : null;
      const dev = kml && fleetKml ? ((kml - fleetKml) / fleetKml) * 100 : null;
      return { ...a, kml, cpk, dev };
    })
    .sort((a, b) => (b.kml ?? -1) - (a.kml ?? -1));
  const withKml = ranking.filter((r) => r.kml !== null);
  const vehiclePoints: VehiclePoint[] = withKml.map((r) => ({
    plate: r.plate,
    kml: Math.round((r.kml ?? 0) * 100) / 100,
    expected: r.expected,
    cpk: r.cpk ? Math.round(r.cpk * 1000) / 1000 : null,
  }));
  const cpkPoints = [...vehiclePoints].sort((a, b) => (b.cpk ?? 0) - (a.cpk ?? 0));
  const outliers = rows.filter((f) => (f.flags ?? []).length > 0).slice(0, 30);
  const periodLabel = PERIODS.find((p) => p.value === periodo)?.label.toLowerCase();

  return (
    <>
      <PageHeader
        title="Abastecimento"
        description="Indicadores de consumo e custo de combustível calculados a partir dos lançamentos."
        actions={
          can(session, "fuel", "create") && (
            <ButtonLink href="/app/abastecimento/novo">
              <Fuel /> Novo abastecimento
            </ButtonLink>
          )
        }
      />
      <FuelNav active="indicadores" />

      <Card className="mb-6">
        <form method="get" action="/app/abastecimento/indicadores" className="flex flex-wrap items-center gap-2 p-3">
          <FilterSelect name="periodo" value={periodo} placeholder="Últimos 6 meses" options={PERIODS.filter((p) => p.value !== "6")} />
          <FilterSelect name="veiculo" value={vehicle} placeholder="Todos os veículos" options={vehicleOptions} />
          <button type="submit" className="h-9 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white hover:bg-ink-800">
            Aplicar
          </button>
          {(periodo !== "6" || vehicle) && (
            <Link href="/app/abastecimento/indicadores" className="h-9 rounded-lg px-3 text-sm leading-9 text-ink-600 hover:bg-ink-100">
              Limpar
            </Link>
          )}
        </form>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="Sem abastecimentos no período"
            description="Os indicadores são calculados a partir dos lançamentos. Lance os abastecimentos com o hodômetro para acompanhar consumo e custos."
            action={
              can(session, "fuel", "create") && (
                <ButtonLink href="/app/abastecimento/novo">
                  <Fuel /> Lançar abastecimento
                </ButtonLink>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Gasto no período" value={fmtMoney(totSpent)} hint={`${rows.length} abastecimento(s) · ${periodLabel}`} icon={Wallet} />
            <StatCard label="Litros" value={fmtNumber(totLiters, 0)} hint={totLiters ? `Preço médio ${fmtMoney(totSpent / totLiters)}/L` : undefined} icon={Droplets} />
            <StatCard label="Km apurados" value={fmtKm(totDist)} hint={fleetCpk ? `${fmtMoney(fleetCpk)} por km` : "Sem distância apurada"} icon={Route} />
            <StatCard label="Consumo médio da frota" value={fleetKml ? `${fmtNumber(fleetKml, 2)} km/L` : "—"} hint="Ponderado por litros" icon={Gauge} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Gastos mensais (R$)" description="Valor total abastecido por mês." />
              <div className="p-4">
                <MonthlySpendChart data={monthData} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Litros por mês" description="Volume abastecido por mês." />
              <div className="p-4">
                <MonthlyLitersChart data={monthData} />
              </div>
            </Card>
          </div>

          {vehiclePoints.length === 0 ? (
            <Card>
              <EmptyState
                icon={Gauge}
                title="Dados insuficientes para calcular consumo"
                description="O km/L é calculado a partir do segundo abastecimento de cada veículo (diferença de hodômetro entre lançamentos)."
              />
            </Card>
          ) : (
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader title="Consumo médio por veículo (km/L)" description="Barras: consumo real no período · losango: consumo esperado do cadastro." />
                <div className="p-4">
                  <ConsumptionChart data={vehiclePoints} />
                </div>
              </Card>
              <Card>
                <CardHeader title="Custo de combustível por km" description="Gasto dividido pela distância apurada (R$/km)." />
                <div className="p-4">
                  <CostPerKmChart data={cpkPoints} />
                </div>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader title="Comparativo entre veículos" description="Ordenado do mais econômico para o menos econômico. Desvio em relação ao consumo médio da frota." />
            <Table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Veículo</th>
                  <th className="text-right">Abast.</th>
                  <th className="text-right">Km rodados</th>
                  <th className="text-right">Litros</th>
                  <th className="text-right">Gasto</th>
                  <th className="text-right">km/L</th>
                  <th className="text-right">Esperado</th>
                  <th className="text-right">R$/km</th>
                  <th className="text-right">Desvio vs frota</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((r, i) => (
                  <tr key={r.id}>
                    <td className="tabular-nums text-ink-400">{r.kml !== null ? i + 1 : "—"}</td>
                    <td>
                      <Link href={`/app/veiculos/${r.id}`} className="font-mono text-xs font-bold hover:text-brand-700">
                        {r.plate}
                      </Link>
                      <span className="ml-2 text-xs text-ink-500">{r.model}</span>
                    </td>
                    <td className="text-right tabular-nums">{r.entries}</td>
                    <td className="text-right tabular-nums">{r.dist ? fmtKm(r.dist) : "—"}</td>
                    <td className="text-right tabular-nums">{fmtNumber(r.liters, 0)}</td>
                    <td className="text-right tabular-nums">{fmtMoney(r.spent)}</td>
                    <td className="text-right font-medium tabular-nums">{r.kml ? fmtNumber(r.kml, 2) : "—"}</td>
                    <td className="text-right tabular-nums text-ink-500">{r.expected ? fmtNumber(r.expected, 2) : "—"}</td>
                    <td className="text-right tabular-nums">{r.cpk ? fmtMoney(r.cpk) : "—"}</td>
                    <td className="text-right">
                      {r.dev === null ? (
                        <span className="text-ink-400">—</span>
                      ) : (
                        <Badge tone={r.dev <= -15 ? "danger" : r.dev < -5 ? "warning" : "success"} dot={false}>
                          {r.dev > 0 ? "+" : ""}
                          {fmtNumber(r.dev, 1)}%
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card>
            <CardHeader
              title="Abastecimentos fora do padrão"
              description="Lançamentos com divergência no período (até 30 mais recentes)."
              actions={
                outliers.length > 0 && (
                  <ButtonLink href="/app/abastecimento?divergencia=pendentes" variant="outline" size="sm">
                    Ver pendentes
                  </ButtonLink>
                )
              }
            />
            {outliers.length === 0 ? (
              <div className="flex items-center gap-3 px-5 py-6 text-sm text-emerald-700">
                <CheckCircle2 className="size-5" /> Nenhum abastecimento fora do padrão no período.
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Veículo</th>
                    <th className="text-right">Litros</th>
                    <th className="text-right">km/L</th>
                    <th>Divergências</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {outliers.map((f) => (
                    <tr key={f.id}>
                      <td className="whitespace-nowrap">
                        <Link href={`/app/abastecimento/${f.id}`} className="font-medium hover:text-brand-700">
                          {fmtDateTime(f.fueled_at)}
                        </Link>
                      </td>
                      <td className="font-mono text-xs font-bold">{formatPlate((f.vehicles as unknown as { plate: string } | null)?.plate)}</td>
                      <td className="text-right tabular-nums">{fmtNumber(f.liters, 1)}</td>
                      <td className="text-right tabular-nums">{f.km_per_liter ? fmtNumber(f.km_per_liter, 2) : "—"}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {(f.flags as string[]).map((fl) => (
                            <Badge key={fl} tone="warning" dot={false}>
                              {flagShort[fl] ?? fl}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td>{f.reviewed ? <Badge tone="neutral">Revisado</Badge> : <Badge tone="warning">Pendente</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
