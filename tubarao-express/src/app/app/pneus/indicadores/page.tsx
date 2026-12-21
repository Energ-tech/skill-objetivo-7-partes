import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CircleDot, Gauge, AlertTriangle, Package, Wrench } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/badge";
import { Table } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, fmtKm, fmtMoney, formatPlate } from "@/lib/format";
import { tireStatusLabels } from "@/lib/labels";
import { TreadBar, VehiclePos, fmtCpk, type TireStat } from "../tire-ui";
import { HBarChart } from "./bar-chart";

export const metadata: Metadata = { title: "Indicadores de pneus" };
const TOP = 10;

export default async function TireIndicatorsPage() {
  await requirePermission("tires");
  const supabase = await createClient();
  const [{ data: stats }, { data: costs }] = await Promise.all([
    supabase.from("tire_stats").select("*").order("serial_number"),
    supabase.from("cost_entries").select("vehicle_id, plate, amount").eq("category", "tires"),
  ]);
  const all = (stats ?? []) as TireStat[];
  const active = all.filter((t) => t.status !== "discarded");

  // CPK médio por marca/modelo (ponderado: custo total / km rodado)
  const groups = new Map<string, { cost: number; km: number; n: number }>();
  for (const t of all) {
    if (t.cpk === null) continue;
    const key = `${t.brand}${t.model ? ` ${t.model}` : ""}`;
    const g = groups.get(key) ?? { cost: 0, km: 0, n: 0 };
    g.cost += Number(t.total_cost);
    g.km += Number(t.total_cost) / Number(t.cpk);
    g.n += 1;
    groups.set(key, g);
  }
  const cpkByModel = [...groups.entries()]
    .map(([label, g]) => ({ label, value: g.cost / g.km, hint: `${g.n} pneu(s) · ${fmtKm(g.km)} rodados` }))
    .sort((a, b) => a.value - b.value)
    .slice(0, TOP);

  const kmByTire = all
    .filter((t) => Number(t.km_total) > 0)
    .sort((a, b) => Number(b.km_total) - Number(a.km_total))
    .slice(0, TOP)
    .map((t) => ({ label: `${t.serial_number}${t.fire_number ? ` #${t.fire_number}` : ""}`, value: Number(t.km_total), hint: `${t.brand} ${t.model ?? ""} · ${tireStatusLabels[t.status]?.[0] ?? t.status}` }));

  const byVehicle = new Map<string, { plate: string; amount: number }>();
  for (const c of costs ?? []) {
    if (!c.vehicle_id || !c.plate) continue;
    const g = byVehicle.get(c.vehicle_id) ?? { plate: c.plate, amount: 0 };
    g.amount += Number(c.amount);
    byVehicle.set(c.vehicle_id, g);
  }
  const costByVehicle = [...byVehicle.values()]
    .filter((v) => v.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP)
    .map((v) => ({ label: formatPlate(v.plate), value: v.amount }));

  const totalCost = all.reduce((a, t) => a + Number(t.total_cost), 0);
  const totalKmCpk = all.reduce((a, t) => a + (t.cpk ? Number(t.total_cost) / Number(t.cpk) : 0), 0);
  const costWithKm = all.reduce((a, t) => a + (t.cpk ? Number(t.total_cost) : 0), 0);
  const fleetCpk = totalKmCpk > 0 ? costWithKm / totalKmCpk : null;

  const near = active.filter((t) => t.near_limit);
  const irregular = active.filter((t) => t.irregular_wear);
  const stock = active.filter((t) => t.status === "stock");
  const service = active.filter((t) => t.status === "maintenance" || t.status === "retreading");

  return (
    <>
      <PageHeader
        title="Indicadores de pneus"
        description="CPK, quilometragem e custos calculados a partir das movimentações e inspeções registradas."
        breadcrumbs={[{ label: "Pneus", href: "/app/pneus" }, { label: "Indicadores" }]}
      />

      {all.length === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="Sem dados para indicadores"
            description="Cadastre pneus e registre instalações, remoções e inspeções. Os indicadores são calculados automaticamente."
            action={
              <ButtonLink href="/app/pneus/novo">
                Cadastrar pneu
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="CPK médio da frota" value={fmtCpk(fleetCpk)} icon={Gauge} hint="Custo total ÷ km rodados" />
            <StatCard label="Investimento em pneus" value={fmtMoney(totalCost)} icon={CircleDot} hint="Aquisição + serviços" />
            <StatCard label="Próximos do limite" value={near.length} icon={AlertTriangle} tone={near.length ? "danger" : "neutral"} href="/app/pneus?situation=near_limit" />
            <StatCard label="Em estoque" value={stock.length} icon={Package} href="/app/pneus?status=stock" />
          </div>

          <div className="mb-6 grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="CPK médio por marca / modelo" description="Menor é melhor. Considera apenas pneus com km rodado." />
              {cpkByModel.length === 0 ? (
                <ChartEmpty text="Ainda não há pneus com km rodado para calcular o CPK." />
              ) : (
                <div className="p-4">
                  <HBarChart data={cpkByModel} format="cpk" valueLabel="CPK" />
                </div>
              )}
            </Card>
            <Card>
              <CardHeader title={`Km rodado por pneu (top ${TOP})`} description="Quilometragem total, incluindo vidas anteriores." />
              {kmByTire.length === 0 ? (
                <ChartEmpty text="Nenhum pneu com quilometragem registrada." />
              ) : (
                <div className="p-4">
                  <HBarChart data={kmByTire} format="km" valueLabel="Km total" />
                </div>
              )}
            </Card>
            <Card className="xl:col-span-2">
              <CardHeader
                title="Custo de pneus por veículo"
                description="Aquisição dos pneus instalados + serviços (recapagens, consertos) lançados nas movimentações do veículo."
              />
              {costByVehicle.length === 0 ? (
                <ChartEmpty text="Nenhum custo de pneus vinculado a veículos ainda." />
              ) : (
                <div className="p-4">
                  <HBarChart data={costByVehicle} format="money" valueLabel="Custo" />
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <TireList title="Próximos do limite de sulco" icon={Gauge} rows={near} empty="Nenhum pneu próximo do limite." />
            <TireList title="Com desgaste irregular" icon={AlertTriangle} rows={irregular} empty="Nenhum pneu com desgaste irregular." />
            <TireList title="Disponíveis em estoque" icon={Package} rows={stock} empty="Nenhum pneu em estoque." />
            <TireList title="Em conserto / recapagem" icon={Wrench} rows={service} empty="Nenhum pneu em conserto ou recapagem." />
          </div>
        </>
      )}
    </>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="px-5 py-10 text-center text-sm text-ink-500">{text}</p>;
}

function TireList({ title, icon: Icon, rows, empty }: { title: string; icon: typeof Gauge; rows: TireStat[]; empty: string }) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Icon className="size-4 text-ink-400" /> {title} <span className="text-xs font-normal text-ink-500">({rows.length})</span>
          </span>
        }
      />
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-500">{empty}</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Pneu</th>
              <th>Status</th>
              <th>Local</th>
              <th>Sulco / vida</th>
              <th>Última inspeção</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 15).map((t) => (
              <tr key={t.id}>
                <td>
                  <Link href={`/app/pneus/${t.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                    {t.serial_number}
                  </Link>
                  <p className="text-xs text-ink-500">
                    {t.brand} · {t.size}
                  </p>
                </td>
                <td>
                  <StatusBadge map={tireStatusLabels} value={t.status} />
                </td>
                <td>
                  <VehiclePos id={t.vehicle_id} plate={t.vehicle_plate} position={t.position} />
                </td>
                <td>
                  <TreadBar pct={t.tread_life_pct} tread={t.current_tread_mm} nearLimit={t.near_limit} compact />
                </td>
                <td className="whitespace-nowrap text-xs">{t.last_inspection_at ? fmtDateTime(t.last_inspection_at) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {rows.length > 15 && <p className="border-t border-ink-100 px-5 py-2 text-xs text-ink-500">Mostrando 15 de {rows.length}.</p>}
    </Card>
  );
}
