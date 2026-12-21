import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, AlertTriangle, BadgePercent, BarChart3, CheckCircle2, FileWarning, Gauge, Plus, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Table } from "@/components/ui/table";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtMoney, formatPlate, todayISO } from "@/lib/format";
import { fineSeverityLabels } from "@/lib/labels";
import { POINTS_ALERT, addDays, addMonths, isISODate, spDate } from "../constants";
import { MonthlyChart, RankChart, type MonthPoint, type RankPoint } from "./charts";

export const metadata: Metadata = { title: "Painel financeiro de multas" };

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

type FineRow = {
  id: string;
  vehicle_id: string | null;
  plate: string;
  driver_id: string | null;
  authority: string;
  severity: string | null;
  points: number | null;
  amount: number;
  paid_amount: number | null;
  payment_status: string;
  due_date: string | null;
  infraction_at: string;
  drivers: { name: string } | null;
};

function rank(map: Map<string, RankPoint>, key: string, name: string, amount: number) {
  const cur = map.get(key) ?? { name, amount: 0, count: 0 };
  cur.amount += amount;
  cur.count += 1;
  map.set(key, cur);
}
const top = (m: Map<string, RankPoint>, n = 10) =>
  [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n).map((r) => ({ ...r, amount: Math.round(r.amount * 100) / 100 }));

export default async function FinesFinancePage({ searchParams }: PageProps<"/app/multas/financeiro">) {
  const session = await requirePermission("fines");
  const sp = await searchParams;
  const today = todayISO();
  const defFrom = addDays(addMonths(today, -12), 1);
  let from = typeof sp.from === "string" && isISODate(sp.from) ? sp.from : defFrom;
  let to = typeof sp.to === "string" && isISODate(sp.to) ? sp.to : today;
  if (from > to) [from, to] = [to, from];
  const isDefault = from === defFrom && to === today;

  const supabase = await createClient();
  const sel = "id, vehicle_id, plate, driver_id, authority, severity, points, amount, paid_amount, payment_status, due_date, infraction_at, drivers(name)";
  const last12From = addDays(addMonths(today, -12), 1);
  const [{ data: periodData }, { data: last12Data }] = await Promise.all([
    supabase
      .from("fines")
      .select(sel)
      .neq("payment_status", "cancelled")
      .gte("infraction_at", `${from}T00:00:00-03:00`)
      .lt("infraction_at", `${addDays(to, 1)}T00:00:00-03:00`)
      .limit(10000),
    supabase
      .from("fines")
      .select("driver_id, points, drivers(name)")
      .neq("payment_status", "cancelled")
      .not("driver_id", "is", null)
      .gte("infraction_at", `${last12From}T00:00:00-03:00`)
      .limit(10000),
  ]);
  const rows = (periodData ?? []) as unknown as FineRow[];

  const totals = { autuado: 0, pago: 0, aberto: 0, vencido: 0, economia: 0, pontos: 0, count: rows.length, paidCount: 0, overdueCount: 0 };
  const months = new Map<string, MonthPoint>();
  // Meses do período (máx. 36 colunas)
  for (let m = from.slice(0, 7), i = 0; m <= to.slice(0, 7) && i < 36; i++) {
    const [y, mm] = m.split("-").map(Number);
    months.set(m, { month: m, label: `${MONTHS[mm - 1]}/${String(y).slice(2)}`, paid: 0, open: 0 });
    m = addMonths(`${m}-15`, 1).slice(0, 7);
  }
  const byVehicle = new Map<string, RankPoint>();
  const byDriver = new Map<string, RankPoint>();
  const byAuthority = new Map<string, RankPoint>();
  const bySeverity = new Map<string, RankPoint>();
  const driverPeriod = new Map<string, { name: string; points: number; count: number; amount: number }>();

  for (const f of rows) {
    const amount = Number(f.amount);
    const paid = f.payment_status === "paid";
    const isOpen = f.payment_status === "pending" || f.payment_status === "contested";
    totals.autuado += amount;
    totals.pontos += f.points ?? 0;
    if (paid) {
      const pa = Number(f.paid_amount ?? amount);
      totals.pago += pa;
      totals.paidCount++;
      if (pa < amount) totals.economia += amount - pa;
    }
    if (isOpen) totals.aberto += amount;
    if (f.payment_status === "pending" && f.due_date && f.due_date < today) {
      totals.vencido += amount;
      totals.overdueCount++;
    }
    const mp = months.get(spDate(f.infraction_at).slice(0, 7));
    if (mp) {
      if (paid) mp.paid += Number(f.paid_amount ?? amount);
      else if (isOpen) mp.open += amount;
    }
    rank(byVehicle, f.plate, formatPlate(f.plate), amount);
    rank(byDriver, f.driver_id ?? "none", f.drivers?.name ?? "Não identificado", amount);
    rank(byAuthority, f.authority, f.authority, amount);
    if (f.severity) rank(bySeverity, f.severity, fineSeverityLabels[f.severity] ?? f.severity, amount);
    if (f.driver_id) {
      const d = driverPeriod.get(f.driver_id) ?? { name: f.drivers?.name ?? "—", points: 0, count: 0, amount: 0 };
      d.points += f.points ?? 0;
      d.count++;
      d.amount += amount;
      driverPeriod.set(f.driver_id, d);
    }
  }

  const points12 = new Map<string, { name: string; points: number }>();
  for (const f of (last12Data ?? []) as unknown as { driver_id: string; points: number | null; drivers: { name: string } | null }[]) {
    const d = points12.get(f.driver_id) ?? { name: f.drivers?.name ?? "—", points: 0 };
    d.points += f.points ?? 0;
    points12.set(f.driver_id, d);
  }
  const driverIds = new Set([...driverPeriod.keys(), ...points12.keys()]);
  const driverTable = [...driverIds]
    .map((id) => ({
      id,
      name: driverPeriod.get(id)?.name ?? points12.get(id)?.name ?? "—",
      periodPoints: driverPeriod.get(id)?.points ?? 0,
      count: driverPeriod.get(id)?.count ?? 0,
      amount: driverPeriod.get(id)?.amount ?? 0,
      points12: points12.get(id)?.points ?? 0,
    }))
    .sort((a, b) => b.points12 - a.points12 || b.periodPoints - a.periodPoints);
  const atRisk = driverTable.filter((d) => d.points12 >= POINTS_ALERT).length;

  const monthly = [...months.values()].map((m) => ({ ...m, paid: Math.round(m.paid * 100) / 100, open: Math.round(m.open * 100) / 100 }));
  const severity = ["leve", "media", "grave", "gravissima"].map((s) => bySeverity.get(s)).filter((x): x is RankPoint => !!x);
  const listLink = (extra: string) => `/app/multas?from=${from}&to=${to}${extra}`;

  return (
    <>
      <PageHeader
        title="Painel financeiro de multas"
        description="Valores autuados, pagos e em aberto, distribuição por veículo, condutor, órgão e gravidade."
        breadcrumbs={[{ label: "Multas", href: "/app/multas" }, { label: "Painel financeiro" }]}
        actions={
          <ButtonLink href={listLink("")} variant="outline">
            Ver multas do período
          </ButtonLink>
        }
      />

      <Card className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3 p-3">
          <label className="text-xs font-semibold text-ink-700">
            Infrações de
            <input type="date" name="from" defaultValue={from} className="input mt-1 w-auto" />
          </label>
          <label className="text-xs font-semibold text-ink-700">
            até
            <input type="date" name="to" defaultValue={to} className="input mt-1 w-auto" />
          </label>
          <button type="submit" className="h-9 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white hover:bg-ink-800">
            Aplicar
          </button>
          {!isDefault && (
            <Link href="/app/multas/financeiro" className="h-9 rounded-lg px-3 text-sm leading-9 text-ink-600 hover:bg-ink-100">
              Últimos 12 meses
            </Link>
          )}
          <p className="ml-auto self-center text-xs text-ink-500">
            Período: {fmtDate(from)} a {fmtDate(to)} · multas canceladas não entram nos valores
          </p>
        </form>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="Sem multas no período"
            description="Os indicadores e gráficos são calculados a partir das multas cadastradas. Altere o período ou cadastre os autos de infração recebidos."
            action={
              can(session, "fines", "create") && (
                <ButtonLink href="/app/multas/nova">
                  <Plus /> Cadastrar multa
                </ButtonLink>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Total autuado" value={fmtMoney(totals.autuado)} hint={`${totals.count} ${totals.count === 1 ? "multa" : "multas"}`} icon={FileWarning} href={listLink("")} />
            <StatCard label="Pago" value={fmtMoney(totals.pago)} hint={`${totals.paidCount} pagas`} icon={CheckCircle2} tone="success" href={listLink("&payment=paid")} />
            <StatCard label="Em aberto" value={fmtMoney(totals.aberto)} hint="Pendentes e em recurso" icon={Wallet} tone="warning" href={listLink("&payment=pending")} />
            <StatCard label="Vencido" value={fmtMoney(totals.vencido)} hint={`${totals.overdueCount} vencidas`} icon={AlarmClock} tone="danger" href={listLink("&overdue=1")} />
            <StatCard label="Economia c/ desconto" value={fmtMoney(totals.economia)} hint="Valor − valor pago" icon={BadgePercent} tone="success" />
            <StatCard label="Pontos acumulados" value={totals.pontos} hint="Soma dos pontos no período" icon={Gauge} />
          </div>

          <Card className="mb-6">
            <CardHeader title="Evolução mensal" description="Valores por mês da infração: pagos (valor efetivamente pago) e em aberto (pendentes e em recurso)." />
            <div className="p-4">
              <MonthlyChart data={monthly} />
            </div>
          </Card>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <ChartCard title="Por veículo" description="Top 10 por valor autuado" data={top(byVehicle)} />
            <ChartCard title="Por condutor" description="Top 10 por valor autuado" data={top(byDriver)} />
            <ChartCard title="Por órgão autuador" description="Valor autuado por órgão" data={top(byAuthority)} />
            <ChartCard title="Por gravidade" description="Valor autuado por gravidade da infração" data={severity} />
          </div>

          <Card>
            <CardHeader
              title="Pontuação dos condutores"
              description={`Soma dos pontos das multas vinculadas. Alerta a partir de ${POINTS_ALERT} pontos nos últimos 12 meses.`}
              actions={atRisk > 0 && <Badge tone="danger">{atRisk} {atRisk === 1 ? "condutor" : "condutores"} em risco</Badge>}
            />
            {driverTable.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-500">Nenhuma multa com condutor identificado. Indique o condutor nas multas para acompanhar a pontuação.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>Condutor</th>
                    <th className="text-right">Multas no período</th>
                    <th className="text-right">Valor no período</th>
                    <th className="text-right">Pontos no período</th>
                    <th className="text-right">Pontos (12 meses)</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {driverTable.map((d) => (
                    <tr key={d.id} className={d.points12 >= POINTS_ALERT ? "bg-brand-50/60" : undefined}>
                      <td>
                        <Link href={`/app/multas?driver=${d.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {d.name}
                        </Link>
                      </td>
                      <td className="text-right tabular-nums">{d.count}</td>
                      <td className="text-right tabular-nums">{fmtMoney(d.amount)}</td>
                      <td className="text-right tabular-nums">{d.periodPoints}</td>
                      <td className="text-right font-semibold tabular-nums">{d.points12}</td>
                      <td>
                        {d.points12 >= POINTS_ALERT ? (
                          <Badge tone="danger">
                            <AlertTriangle className="size-3" /> Risco de suspensão da CNH
                          </Badge>
                        ) : d.points12 >= POINTS_ALERT * 0.7 ? (
                          <Badge tone="warning">Atenção</Badge>
                        ) : (
                          <Badge tone="success">Regular</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function ChartCard({ title, description, data }: { title: string; description: string; data: RankPoint[] }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="p-4">
        {data.length === 0 ? <p className="py-6 text-center text-sm text-ink-500">Sem dados no período.</p> : <RankChart data={data} />}
      </div>
    </Card>
  );
}
