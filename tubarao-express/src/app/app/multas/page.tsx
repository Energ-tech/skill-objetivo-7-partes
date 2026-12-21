import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, BarChart3, CalendarClock, FileWarning, Plug, Plus, UserCheck, Wallet } from "lucide-react";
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
import { fmtDate, fmtMoney, formatPlate, todayISO } from "@/lib/format";
import { fineIndicationLabels, finePaymentLabels, fineSeverityLabels, options } from "@/lib/labels";
import { addDays, diffDays, isISODate } from "./constants";

export const metadata: Metadata = { title: "Multas" };
const PAGE_SIZE = 20;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export default async function FinesPage({ searchParams }: PageProps<"/app/multas">) {
  const session = await requirePermission("fines");
  const sp = await searchParams;
  const q = str(sp.q);
  const payment = str(sp.payment);
  const indication = str(sp.indication);
  const vehicle = str(sp.vehicle);
  const driver = str(sp.driver);
  const from = isISODate(str(sp.from)) ? str(sp.from) : "";
  const to = isISODate(str(sp.to)) ? str(sp.to) : "";
  const overdue = str(sp.overdue) === "1";
  const due = str(sp.due) === "7";
  const page = Math.max(1, Number(sp.page) || 1);
  const today = todayISO();

  const supabase = await createClient();
  let query = supabase
    .from("fines")
    .select(
      "id, ait_number, authority, plate, description, infraction_code, severity, infraction_at, amount, discount_amount, due_date, payment_status, indication_status, indication_deadline, vehicle_id, drivers(name)",
      { count: "exact" },
    )
    .order("infraction_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()*]/g, "");
    const plate = safe.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const parts = [`ait_number.ilike.%${safe}%`, `description.ilike.%${safe}%`, `authority.ilike.%${safe}%`];
    if (plate) parts.push(`plate.ilike.%${plate}%`);
    query = query.or(parts.join(","));
  }
  if (payment) query = query.eq("payment_status", payment);
  if (indication) query = query.eq("indication_status", indication);
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (driver) query = query.eq("driver_id", driver);
  if (from) query = query.gte("infraction_at", `${from}T00:00:00-03:00`);
  if (to) query = query.lt("infraction_at", `${addDays(to, 1)}T00:00:00-03:00`);
  if (overdue) query = query.eq("payment_status", "pending").lt("due_date", today);
  if (due) query = query.eq("payment_status", "pending").gte("due_date", today).lte("due_date", addDays(today, 7));

  const [{ data: rows, count }, { data: summary }, vehicles, drivers] = await Promise.all([
    query,
    supabase.from("fines").select("payment_status, indication_status, due_date, amount"),
    getVehicleOptions(),
    getDriverOptions(),
  ]);

  const k = { pending: 0, overdue: 0, dueSoon: 0, indication: 0, open: 0, total: summary?.length ?? 0 };
  for (const f of summary ?? []) {
    if (f.payment_status === "pending") {
      k.pending++;
      if (f.due_date && f.due_date < today) k.overdue++;
      else if (f.due_date && f.due_date <= addDays(today, 7)) k.dueSoon++;
    }
    if (f.payment_status === "pending" || f.payment_status === "contested") k.open += Number(f.amount);
    if (f.indication_status === "pending" && f.payment_status !== "cancelled") k.indication++;
  }
  const hasFilters = !!(q || payment || indication || vehicle || driver || from || to || overdue || due);
  const canCreate = can(session, "fines", "create");

  return (
    <>
      <PageHeader
        title="Multas"
        description="Autos de infração, vencimentos, indicação de condutor e pagamentos da frota."
        actions={
          <>
            <ButtonLink href="/app/multas/financeiro" variant="outline">
              <BarChart3 /> Painel financeiro
            </ButtonLink>
            {canCreate && (
              <ButtonLink href="/app/multas/nova">
                <Plus /> Nova multa
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Pendentes" value={k.pending} icon={FileWarning} tone="warning" href="/app/multas?payment=pending" />
        <StatCard label="Vencidas" value={k.overdue} icon={AlarmClock} tone="danger" href="/app/multas?overdue=1" />
        <StatCard label="Vencem em 7 dias" value={k.dueSoon} icon={CalendarClock} tone="warning" href="/app/multas?due=7" />
        <StatCard label="Indicação pendente" value={k.indication} icon={UserCheck} tone={k.indication ? "warning" : "neutral"} href="/app/multas?indication=pending" />
        <div className="col-span-2 md:col-span-1">
          <StatCard label="Valor em aberto" value={fmtMoney(k.open)} icon={Wallet} hint="Pendentes e em recurso" href="/app/multas?payment=pending" />
        </div>
      </div>

      <Link
        href="/app/configuracoes/integracoes"
        className="mb-6 flex items-center gap-2 rounded-lg border border-dashed border-ink-200 bg-white px-3 py-2 text-xs text-ink-500 hover:border-ink-300 hover:text-ink-700"
      >
        <Plug className="size-3.5 shrink-0" />
        Integrações (DETRAN, PRF, DNIT, ANTT, SNE): em preparação. Por enquanto, as multas são cadastradas manualmente.
      </Link>

      <Card>
        <FilterBar basePath="/app/multas" q={q} placeholder="AIT, placa, descrição ou órgão" hasFilters={hasFilters}>
          <FilterSelect name="payment" value={payment} placeholder="Pagamento: todos" options={options(finePaymentLabels)} />
          <FilterSelect name="indication" value={indication} placeholder="Indicação: todas" options={options(fineIndicationLabels)} />
          {vehicles.length > 0 && <FilterSelect name="vehicle" value={vehicle} placeholder="Todos os veículos" options={vehicles} />}
          {drivers.length > 0 && <FilterSelect name="driver" value={driver} placeholder="Todos os condutores" options={drivers} />}
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            De
            <input type="date" name="from" defaultValue={from} className="input w-auto" aria-label="Infração de" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-ink-500">
            até
            <input type="date" name="to" defaultValue={to} className="input w-auto" aria-label="Infração até" />
          </label>
          <label className="flex h-9 items-center gap-2 rounded-lg border border-ink-200 px-3 text-sm text-ink-700">
            <input type="checkbox" name="overdue" value="1" defaultChecked={overdue} className="size-4 accent-brand-600" />
            Somente vencidas
          </label>
          {due && <input type="hidden" name="due" value="7" />}
        </FilterBar>
        {due && (
          <p className="border-b border-ink-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            Exibindo multas pendentes com vencimento nos próximos 7 dias.{" "}
            <Link href="/app/multas" className="font-medium underline">
              Ver todas
            </Link>
          </p>
        )}

        {!rows || rows.length === 0 ? (
          hasFilters || k.total > 0 ? (
            <EmptyState icon={FileWarning} title="Nenhuma multa encontrada" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={FileWarning}
              title="Cadastre a primeira multa"
              description="Registre os autos de infração recebidos com vencimento e prazo de indicação do condutor. O sistema avisa antes de vencer e acompanha pagamentos e pontos na CNH."
              action={
                canCreate && (
                  <ButtonLink href="/app/multas/nova">
                    <Plus /> Cadastrar multa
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
                  <th>AIT</th>
                  <th>Placa</th>
                  <th>Infração</th>
                  <th>Data</th>
                  <th>Condutor</th>
                  <th className="text-right">Valor</th>
                  <th>Vencimento</th>
                  <th>Pagamento</th>
                  <th>Indicação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const pending = f.payment_status === "pending";
                  const days = f.due_date ? diffDays(today, f.due_date) : null;
                  return (
                    <tr key={f.id}>
                      <td>
                        <Link href={`/app/multas/${f.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                          {f.ait_number}
                        </Link>
                        <p className="text-xs text-ink-400">{f.authority}</p>
                      </td>
                      <td>
                        {f.vehicle_id ? (
                          <Link href={`/app/veiculos/${f.vehicle_id}`} className="inline-flex rounded-md border border-ink-300 bg-ink-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-900 hover:border-brand-600">
                            {formatPlate(f.plate)}
                          </Link>
                        ) : (
                          <span className="inline-flex rounded-md border border-dashed border-ink-300 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink-700" title="Veículo não cadastrado">
                            {formatPlate(f.plate)}
                          </span>
                        )}
                      </td>
                      <td className="min-w-52 max-w-xs">
                        <Link href={`/app/multas/${f.id}`} className="line-clamp-2 text-ink-800 hover:text-brand-700">
                          {f.description}
                        </Link>
                        <p className="text-xs text-ink-400">
                          {[f.infraction_code, f.severity ? fineSeverityLabels[f.severity] : null].filter(Boolean).join(" · ")}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(f.infraction_at)}</td>
                      <td className="min-w-32">{(f.drivers as unknown as { name: string } | null)?.name ?? <span className="text-ink-400">Não identificado</span>}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {fmtMoney(f.amount)}
                        {f.discount_amount && pending && <p className="text-xs text-emerald-700">{fmtMoney(f.discount_amount)} c/ desc.</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        {fmtDate(f.due_date)}
                        {pending && days !== null && days < 0 && (
                          <div>
                            <Badge tone="danger">Vencida há {-days} {-days === 1 ? "dia" : "dias"}</Badge>
                          </div>
                        )}
                        {pending && days !== null && days >= 0 && days <= 7 && (
                          <div>
                            <Badge tone="warning">{days === 0 ? "Vence hoje" : `Vence em ${days} ${days === 1 ? "dia" : "dias"}`}</Badge>
                          </div>
                        )}
                      </td>
                      <td>
                        <StatusBadge map={finePaymentLabels} value={f.payment_status} />
                      </td>
                      <td>
                        <StatusBadge map={fineIndicationLabels} value={f.indication_status} />
                        {f.indication_status === "pending" && f.indication_deadline && (
                          <p className={`mt-0.5 text-xs ${f.indication_deadline < today ? "text-brand-700" : "text-ink-400"}`}>
                            até {fmtDate(f.indication_deadline)}
                          </p>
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
              basePath="/app/multas"
              params={{ q, payment, indication, vehicle, driver, from, to, overdue: overdue ? "1" : "", due: due ? "7" : "" }}
            />
          </>
        )}
      </Card>
    </>
  );
}
