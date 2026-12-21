import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertOctagon, Bell, CalendarClock, CheckCircle2, CircleDot, ClipboardList, DollarSign, FileWarning, Fuel, ChevronRight,
  Gauge, Rocket, Settings, Timer, Truck, Users, Wrench,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { can, requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getBranchOptions, getVehicleOptions } from "@/lib/options";
import { fmtDate, fmtKm, fmtMoney, fmtDateTime, formatPlate } from "@/lib/format";
import { NAV } from "@/lib/nav";
import type { AppModule } from "@/lib/types";
import { resolvePeriod } from "./_dashboard/period";
import { DashboardFilters } from "./_dashboard/filters";
import { WelcomeToast } from "./_dashboard/welcome-toast";
import { DriverHome } from "./_dashboard/driver-home";
import {
  CategoryDonut, FinesStatusChart, FuelCharts, MonthlyCostsChart, VehicleCostsChart, WorkOrdersChart,
} from "./_dashboard/charts";
import { CATEGORY_LABELS, type CostCategory } from "./_dashboard/categories";

export const metadata: Metadata = { title: "Dashboard" };

type Summary = {
  vehicles: { total: number; active: number; maintenance: number };
  tires: { total: number; problems: number };
  fines: { pending: number; pending_amount: number; overdue: number; due7: number };
  fines_status: { paid: number; pending: number; overdue: number; contested: number };
  work_orders: { open: number };
  plans: { due_soon: number; overdue: number };
  costs: Record<CostCategory | "total" | "entries", number>;
  costs_monthly: ({ month: string } & Record<CostCategory, number>)[];
  costs_by_vehicle: { vehicle_id: string; plate: string; total: number }[];
  fuel_monthly: { month: string; liters: number; kml: number | null }[];
  wo_monthly: { month: string; opened: number; completed: number }[];
};

const COST_MODULE: Record<CostCategory, AppModule> = { fuel: "fuel", maintenance: "maintenance", tires: "tires", fines: "fines" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const fmtInt = (n: number) => Number(n ?? 0).toLocaleString("pt-BR");

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const session = await requireSession();
  const sp = await searchParams;
  const firstName = session.profile.full_name.split(" ")[0];
  const welcome = sp.bemvindo === "1" ? <WelcomeToast companyName={session.company.trade_name || session.company.name} /> : null;

  // ---------- Motorista: home simplificada ----------
  if (session.profile.role === "driver") {
    return (
      <>
        {welcome}
        <PageHeader title={`${greeting()}, ${firstName}`} description="O que você precisa registrar agora?" />
        <DriverHome session={session} />
      </>
    );
  }

  // ---------- Sem permissão de dashboard: atalhos para os módulos liberados ----------
  if (!can(session, "dashboard")) {
    const items = NAV.flatMap((s) => s.items).filter((i) => i.href !== "/app" && i.href !== "/app/alertas" && can(session, i.module));
    return (
      <>
        {welcome}
        <PageHeader title={`${greeting()}, ${firstName}`} description="Acesse rapidamente as áreas liberadas para o seu perfil." />
        {items.length === 0 ? (
          <Card className="mx-auto max-w-xl p-8 text-center text-sm text-ink-500">
            Seu perfil ainda não tem módulos liberados. Solicite acesso ao administrador da empresa.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((i) => (
              <Link key={i.href} href={i.href} className="card flex items-center justify-between p-5 hover:border-ink-300 hover:shadow-md">
                <span className="font-display font-semibold text-ink-900">{i.label}</span>
                <ChevronRight className="size-4 text-ink-400" />
              </Link>
            ))}
          </div>
        )}
      </>
    );
  }

  // ---------- Dashboard completo ----------
  const supabase = await createClient();
  await supabase.rpc("refresh_alerts", { p_company: null });

  const { period, from, to, label } = resolvePeriod(sp);
  const vehicle = isUuid(str(sp.veiculo)) ? str(sp.veiculo) : "";
  const branch = isUuid(str(sp.unidade)) ? str(sp.unidade) : "";
  const allowedCats = (Object.keys(COST_MODULE) as CostCategory[]).filter((c) => can(session, COST_MODULE[c]));
  const category = allowedCats.includes(str(sp.categoria) as CostCategory) ? (str(sp.categoria) as CostCategory) : "";
  const hasFilters = period !== "mes" || !!vehicle || !!branch || !!category;

  const canVehicles = can(session, "vehicles");
  const canMaint = can(session, "maintenance");
  const [{ data: summaryRaw, error }, { count: fleetCount }, vehicles, branches, { data: critical }, plansRes] = await Promise.all([
    supabase.rpc("dashboard_summary", {
      p_from: from, p_to: to, p_vehicle: vehicle || null, p_branch: branch || null, p_category: category || null,
    }),
    supabase.from("vehicles").select("id", { count: "exact", head: true }),
    canVehicles ? getVehicleOptions() : Promise.resolve([]),
    getBranchOptions(),
    supabase
      .from("notifications")
      .select("id, title, body, link, module, created_at")
      .is("resolved_at", null)
      .eq("severity", "critical")
      .order("created_at", { ascending: false })
      .limit(6),
    canMaint
      ? (() => {
          let q = supabase
            .from("maintenance_plan_status")
            .select("id, name, plate, vehicle_id, due_status, next_due_km, next_due_date, current_km")
            .in("due_status", ["overdue", "due_soon"])
            .order("due_status", { ascending: false })
            .order("next_due_date", { ascending: true, nullsFirst: false })
            .limit(8);
          if (vehicle) q = q.eq("vehicle_id", vehicle);
          if (branch) q = q.eq("branch_id", branch);
          return q;
        })()
      : Promise.resolve({ data: [] as never[] }),
  ]);

  if (error) console.error("dashboard_summary", error);
  const s = summaryRaw as Summary | null;
  const isEmpty = !s || ((fleetCount ?? 0) === 0 && s.costs.entries === 0 && s.tires.total === 0);

  const header = (
    <PageHeader
      title={`${greeting()}, ${firstName}`}
      description={`Visão geral da frota da ${session.company.trade_name || session.company.name}.`}
      actions={
        <ButtonLink href="/app/alertas" variant="outline">
          <Bell /> Ver alertas
        </ButtonLink>
      }
    />
  );

  if (isEmpty) {
    const steps = [
      { module: "vehicles" as const, href: "/app/veiculos/novo", title: "Cadastre os veículos", desc: "Cavalos, caminhões, carretas e implementos, com documentação.", icon: Truck, done: (fleetCount ?? 0) > 0 },
      { module: "drivers" as const, href: "/app/motoristas", title: "Cadastre os motoristas", desc: "CNH, validade e vínculo com o usuário do aplicativo.", icon: Users },
      { module: "tires" as const, href: "/app/pneus", title: "Cadastre os pneus", desc: "Número de fogo, sulco e posição em cada veículo.", icon: CircleDot },
      { module: "maintenance" as const, href: "/app/manutencao/planos", title: "Configure as preventivas", desc: "Planos por km ou por período geram alertas automáticos.", icon: Wrench },
      { module: "fuel" as const, href: "/app/abastecimento", title: "Registre abastecimentos", desc: "Consumo (km/L) e divergências calculados automaticamente.", icon: Fuel },
      { module: "settings" as const, href: "/app/configuracoes", title: "Unidades e usuários", desc: "Filiais, equipe e permissões de cada perfil.", icon: Settings },
    ].filter((st) => can(session, st.module));
    return (
      <>
        {welcome}
        {header}
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 bg-gradient-to-br from-ink-950 to-ink-800 px-6 py-8 text-white">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600">
                <Rocket className="size-6" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold">Vamos colocar sua frota no ar</h2>
                <p className="mt-1 max-w-2xl text-sm text-ink-300">
                  Seu painel ainda não tem dados. Assim que você cadastrar veículos e lançar abastecimentos, manutenções, pneus e multas,
                  os indicadores e gráficos aparecem aqui automaticamente — sempre com dados reais.
                </p>
              </div>
            </div>
          </div>
          <ol className="grid gap-px bg-ink-100 sm:grid-cols-2 lg:grid-cols-3">
            {steps.map((st, i) => (
              <li key={st.href} className="bg-white">
                <Link href={st.href} className="group flex h-full gap-3 p-5 hover:bg-ink-50">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-sm font-bold text-ink-700 group-hover:border-brand-600 group-hover:text-brand-700">
                    {st.done ? <CheckCircle2 className="size-5 text-emerald-600" /> : i + 1}
                  </span>
                  <span>
                    <span className="flex items-center gap-2 font-display font-semibold text-ink-900">
                      <st.icon className="size-4 text-brand-600" /> {st.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-500">{st.desc}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      </>
    );
  }

  const cats = category ? [category] : allowedCats;
  const showCosts = allowedCats.length > 0;
  const costCards: { cat: CostCategory; icon: typeof Fuel }[] = [
    { cat: "maintenance", icon: Wrench },
    { cat: "fuel", icon: Fuel },
    { cat: "tires", icon: CircleDot },
    { cat: "fines", icon: FileWarning },
  ];
  const periodText = `${fmtDate(from)} a ${fmtDate(to)}`;

  return (
    <>
      {welcome}
      {header}
      <DashboardFilters
        period={period}
        from={from}
        to={to}
        vehicle={vehicle}
        branch={branch}
        category={category}
        vehicles={vehicles}
        branches={branches}
        categories={allowedCats.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
        hasFilters={hasFilters}
      />

      {/* Indicadores operacionais (situação atual) */}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {canVehicles && (
          <>
            <StatCard label="Veículos" value={fmtInt(s.vehicles.total)} icon={Truck} href="/app/veiculos" />
            <StatCard label="Ativos" value={fmtInt(s.vehicles.active)} tone="success" icon={Gauge} href="/app/veiculos?status=active" />
            <StatCard label="Em manutenção" value={fmtInt(s.vehicles.maintenance)} tone={s.vehicles.maintenance ? "warning" : "neutral"} icon={Wrench} href="/app/veiculos?status=maintenance" />
          </>
        )}
        {can(session, "tires") && (
          <>
            <StatCard label="Pneus" value={fmtInt(s.tires.total)} hint="Exceto descartados" icon={CircleDot} href="/app/pneus" />
            <StatCard label="Pneus com problemas" value={fmtInt(s.tires.problems)} hint="Sulco no limite ou desgaste irregular" tone={s.tires.problems ? "danger" : "neutral"} icon={AlertOctagon} href="/app/pneus/indicadores" />
          </>
        )}
        {can(session, "fines") && (
          <>
            <StatCard label="Multas pendentes" value={fmtInt(s.fines.pending)} hint={`${fmtMoney(s.fines.pending_amount)}${s.fines.overdue ? ` · ${s.fines.overdue} vencida(s)` : ""}`} tone={s.fines.overdue ? "danger" : s.fines.pending ? "warning" : "neutral"} icon={FileWarning} href="/app/multas" />
            <StatCard label="Vencem em 7 dias" value={fmtInt(s.fines.due7)} hint="Multas pendentes" tone={s.fines.due7 ? "warning" : "neutral"} icon={Timer} href="/app/multas" />
          </>
        )}
        {canMaint && (
          <>
            <StatCard label="OS abertas" value={fmtInt(s.work_orders.open)} hint="Abertas, em execução ou aguardando peças" icon={ClipboardList} href="/app/manutencao" />
            <StatCard label="Preventivas" value={fmtInt(s.plans.due_soon + s.plans.overdue)} hint={`${s.plans.overdue} vencida(s) · ${s.plans.due_soon} próxima(s)`} tone={s.plans.overdue ? "danger" : s.plans.due_soon ? "warning" : "neutral"} icon={CalendarClock} href="/app/manutencao/planos" />
          </>
        )}
      </div>

      {/* Custos do período */}
      {showCosts && (
        <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink-900">Custos da frota</h2>
            <p className="text-xs text-ink-500">{label} · {periodText}</p>
          </div>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
            {costCards
              .filter((c) => allowedCats.includes(c.cat) && (!category || category === c.cat))
              .map((c) => (
                <StatCard key={c.cat} label={CATEGORY_LABELS[c.cat]} value={fmtMoney(s.costs[c.cat])} icon={c.icon} />
              ))}
            <div className="col-span-2 lg:col-span-1">
              <div className="card h-full border-ink-900 bg-ink-950 p-4 text-white">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-300">Custo total</p>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600">
                    <DollarSign className="size-4" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">{fmtMoney(s.costs.total)}</p>
                <p className="mt-0.5 text-xs text-ink-400">{fmtInt(s.costs.entries)} lançamento(s)</p>
              </div>
            </div>
          </div>

          <div className="mb-6 grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Evolução mensal dos custos" description="Valores por categoria em cada mês do período." />
              <CardBody>
                <MonthlyCostsChart data={s.costs_monthly} categories={cats} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Custos por categoria" description={periodText} />
              <CardBody>
                <CategoryDonut data={cats.map((c) => ({ key: c, value: Number(s.costs[c]) }))} />
              </CardBody>
            </Card>
          </div>
          <Card className="mb-6">
            <CardHeader title="Custos por veículo" description="Os 10 veículos com maior custo no período." />
            <CardBody>
              <VehicleCostsChart data={s.costs_by_vehicle.map((v) => ({ plate: formatPlate(v.plate), total: Number(v.total) }))} />
            </CardBody>
          </Card>
        </>
      )}

      {can(session, "fuel") && (
        <Card className="mb-6">
          <CardHeader title="Consumo de combustível" description="Litros abastecidos e média de km/L (abastecimentos com km rodado calculado)." />
          <CardBody>
            <FuelCharts data={s.fuel_monthly.map((f) => ({ ...f, liters: Number(f.liters), kml: f.kml === null ? null : Number(f.kml) }))} />
          </CardBody>
        </Card>
      )}

      {(canMaint || can(session, "fines")) && (
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          {canMaint && (
            <Card>
              <CardHeader title="Histórico de manutenções" description="Ordens de serviço abertas x concluídas por mês." />
              <CardBody>
                <WorkOrdersChart data={s.wo_monthly} />
              </CardBody>
            </Card>
          )}
          {can(session, "fines") && (
            <Card>
              <CardHeader title="Situação das multas" description="Multas com infração no período selecionado." />
              <CardBody>
                <FinesStatusChart data={s.fines_status} />
              </CardBody>
            </Card>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Alertas críticos recentes"
            actions={<Link href="/app/alertas?severidade=critical" className="text-xs font-medium text-brand-700 hover:underline">Ver todos</Link>}
          />
          {critical && critical.length > 0 ? (
            <ul className="divide-y divide-ink-100">
              {critical.map((a) => (
                <li key={a.id}>
                  <Link href={a.link ?? "/app/alertas"} className="flex items-start gap-3 px-5 py-3 hover:bg-ink-50">
                    <AlertOctagon className="mt-0.5 size-4 shrink-0 text-brand-600" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink-900">{a.title}</span>
                      {a.body && <span className="block truncate text-xs text-ink-500">{a.body}</span>}
                      <span className="block text-[11px] text-ink-400">{fmtDateTime(a.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-3 px-5 py-8 text-sm text-ink-500">
              <CheckCircle2 className="size-5 text-emerald-600" /> Nenhum alerta crítico em aberto.
            </div>
          )}
        </Card>
        {canMaint && (
          <Card>
            <CardHeader
              title="Próximas preventivas"
              actions={<Link href="/app/manutencao/planos" className="text-xs font-medium text-brand-700 hover:underline">Ver planos</Link>}
            />
            {plansRes.data && plansRes.data.length > 0 ? (
              <ul className="divide-y divide-ink-100">
                {plansRes.data.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink-900">
                        <span className="font-mono">{formatPlate(p.plate)}</span> · {p.name}
                      </span>
                      <span className="block text-xs text-ink-500">
                        {[p.next_due_km != null && `Prevista aos ${fmtKm(p.next_due_km)} (atual ${fmtKm(p.current_km)})`, p.next_due_date && `Data ${fmtDate(p.next_due_date)}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <Badge tone={p.due_status === "overdue" ? "danger" : "warning"}>{p.due_status === "overdue" ? "Vencida" : "Próxima"}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3 px-5 py-8 text-sm text-ink-500">
                <CheckCircle2 className="size-5 text-emerald-600" /> Nenhuma preventiva próxima ou vencida.
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
