import { formatPlate } from "@/lib/format";
import {
  checklistKindLabels,
  fineIndicationLabels,
  finePaymentLabels,
  fineSeverityLabels,
  fuelFlagLabels,
  fuelTypeLabels,
  maintenanceCategoryLabels,
  tireMovementLabels,
  tireStatusLabels,
  workOrderPriorityLabels,
  workOrderStatusLabels,
  workOrderTypeLabels,
} from "@/lib/labels";
import { monthsOf, periodBounds } from "./filters";
import type { Db, ReportDefinition, ReportFilters, ReportGroup, ReportRow } from "./types";

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

const PAGE = 1000;
const MAX_ROWS = 50000;

type Row = Record<string, unknown>;
type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/** Busca todas as linhas paginando (o PostgREST limita o tamanho de cada página). */
async function fetchAll<T = Row>(build: (from: number, to: number) => Page): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

const n = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const nOrNull = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const sum = (rows: ReportRow[], key: string) => rows.reduce((a, r) => a + n(r[key]), 0);
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const label = (m: Record<string, string | [string, unknown]>, v: unknown) => {
  if (v === null || v === undefined || v === "") return "—";
  const l = m[String(v)];
  return Array.isArray(l) ? l[0] : (l ?? String(v));
};
const embedded = <T>(v: unknown): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v as T | null)) ?? null;
const localDate = (ts: unknown) =>
  ts ? new Date(String(ts)).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : null;

interface VehicleInfo {
  id: string;
  plate: string;
  brand: string;
  model: string;
  branch_id: string | null;
  expected_km_per_l: number | null;
  odometer_km: number | null;
}

/** Veículos visíveis (RLS) e o recorte pedido pelos filtros de veículo/unidade. */
async function vehicleScope(db: Db, f: ReportFilters) {
  const all = await fetchAll<VehicleInfo>((a, b) =>
    db.from("vehicles").select("id, plate, brand, model, branch_id, expected_km_per_l, odometer_km").order("plate").range(a, b),
  );
  const map = new Map(all.map((v) => [v.id, v]));
  const filtered = all.filter((v) => (!f.vehicleId || v.id === f.vehicleId) && (!f.branchId || v.branch_id === f.branchId));
  const restricted = !!(f.vehicleId || f.branchId);
  return {
    map,
    list: filtered,
    ids: restricted ? filtered.map((v) => v.id) : null,
    inScope: (id: unknown) => !restricted || (typeof id === "string" && filtered.some((v) => v.id === id)),
  };
}
type Scope = Awaited<ReturnType<typeof vehicleScope>>;

const plateOf = (s: Scope, id: unknown) => (typeof id === "string" && s.map.get(id) ? formatPlate(s.map.get(id)!.plate) : "—");
const vehicleName = (v: VehicleInfo | undefined) => (v ? `${v.brand} ${v.model}` : "—");

/** Aplica o recorte de veículos a uma consulta (coluna vehicle_id por padrão). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scoped<Q extends { in: (c: string, v: string[]) => any }>(q: Q, s: Scope, col = "vehicle_id"): Q {
  return s.ids ? (q.in(col, s.ids.length ? s.ids : ["00000000-0000-0000-0000-000000000000"]) as Q) : q;
}

const empty = { rows: [], summary: [] };

/* ------------------------------------------------------------------ */
/* Custos                                                              */
/* ------------------------------------------------------------------ */

interface CostEntry {
  vehicle_id: string | null;
  plate: string | null;
  branch_id: string | null;
  category: "fuel" | "maintenance" | "tires" | "fines";
  entry_date: string;
  amount: number;
}

async function costEntries(db: Db, f: ReportFilters) {
  return fetchAll<CostEntry>((a, b) => {
    let q = db
      .from("cost_entries")
      .select("vehicle_id, plate, branch_id, category, entry_date, amount")
      .gte("entry_date", f.from)
      .lte("entry_date", f.to)
      .order("entry_date")
      .range(a, b);
    if (f.vehicleId) q = q.eq("vehicle_id", f.vehicleId);
    if (f.branchId) q = q.eq("branch_id", f.branchId);
    return q;
  });
}

/** Km rodados no período: maior entre (hodômetro máx − mín) e soma das distâncias dos abastecimentos. */
async function kmInPeriod(db: Db, f: ReportFilters, s: Scope) {
  const { start, endExclusive } = periodBounds(f);
  const [readings, fuel] = await Promise.all([
    fetchAll<{ vehicle_id: string; km: number }>((a, b) =>
      scoped(db.from("odometer_readings").select("vehicle_id, km").gte("read_at", start).lt("read_at", endExclusive).order("id").range(a, b), s),
    ),
    fetchAll<{ vehicle_id: string; distance_km: number | null }>((a, b) =>
      scoped(db.from("fuel_entries").select("vehicle_id, distance_km").gte("fueled_at", start).lt("fueled_at", endExclusive).order("id").range(a, b), s),
    ),
  ]);
  const minMax = new Map<string, [number, number]>();
  for (const r of readings) {
    const km = n(r.km);
    const cur = minMax.get(r.vehicle_id);
    minMax.set(r.vehicle_id, cur ? [Math.min(cur[0], km), Math.max(cur[1], km)] : [km, km]);
  }
  const fuelKm = new Map<string, number>();
  for (const r of fuel) fuelKm.set(r.vehicle_id, (fuelKm.get(r.vehicle_id) ?? 0) + n(r.distance_km));
  const out = new Map<string, number>();
  for (const id of new Set([...minMax.keys(), ...fuelKm.keys()])) {
    const mm = minMax.get(id);
    out.set(id, Math.max(mm ? mm[1] - mm[0] : 0, fuelKm.get(id) ?? 0));
  }
  return out;
}

const costsByVehicle: ReportDefinition = {
  id: "custos",
  group: "Custos",
  title: "Comparativo de custos por veículo",
  description: "Combustível, manutenção, pneus e multas por veículo, com km rodados e custo por km no período.",
  usesPeriod: true,
  columns: [
    { key: "plate", label: "Placa", type: "text", width: 11 },
    { key: "vehicle", label: "Veículo", type: "text", width: 24 },
    { key: "fuel", label: "Combustível", type: "money" },
    { key: "maintenance", label: "Manutenção", type: "money" },
    { key: "tires", label: "Pneus", type: "money" },
    { key: "fines", label: "Multas", type: "money" },
    { key: "total", label: "Custo total", type: "money" },
    { key: "km", label: "Km rodados", type: "km" },
    { key: "cost_per_km", label: "Custo/km", type: "money4" },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const [entries, km] = await Promise.all([costEntries(db, f), kmInPeriod(db, f, s)]);
    const acc = new Map<string, ReportRow>();
    const key = (id: string | null) => id ?? "__none__";
    const ensure = (id: string | null) => {
      const k = key(id);
      if (!acc.has(k)) {
        const v = id ? s.map.get(id) : undefined;
        acc.set(k, {
          plate: id ? plateOf(s, id) : "—",
          vehicle: id ? vehicleName(v) : "Sem veículo vinculado (estoque/avulso)",
          fuel: 0, maintenance: 0, tires: 0, fines: 0, total: 0, km: id ? (km.get(id) ?? 0) : null, cost_per_km: null,
        });
      }
      return acc.get(k)!;
    };
    for (const e of entries) {
      const r = ensure(e.vehicle_id);
      r[e.category] = n(r[e.category]) + n(e.amount);
      r.total = n(r.total) + n(e.amount);
    }
    for (const [id, k] of km) if (k > 0 && s.inScope(id)) ensure(id);
    const rows = [...acc.values()].sort((a, b) => n(b.total) - n(a.total));
    for (const r of rows) r.cost_per_km = r.km ? ratio(n(r.total), n(r.km)) : null;
    if (!rows.length) return empty;
    const total = sum(rows, "total");
    const totalKm = sum(rows, "km");
    return {
      rows,
      totals: {
        fuel: sum(rows, "fuel"), maintenance: sum(rows, "maintenance"), tires: sum(rows, "tires"), fines: sum(rows, "fines"),
        total, km: totalKm, cost_per_km: ratio(total, totalKm),
      },
      summary: [
        { label: "Custo total no período", value: total, type: "money" },
        { label: "Km rodados", value: totalKm, type: "km" },
        { label: "Custo médio por km", value: ratio(total, totalKm), type: "money4" },
        { label: "Veículos com lançamentos", value: rows.filter((r) => r.km !== null).length, type: "number" },
      ],
    };
  },
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const monthlyCosts: ReportDefinition = {
  id: "custos-mensais",
  group: "Custos",
  title: "Custos mensais por categoria",
  description: "Evolução mês a mês dos gastos com combustível, manutenção, pneus e multas.",
  usesPeriod: true,
  columns: [
    { key: "month", label: "Mês", type: "text", width: 12 },
    { key: "fuel", label: "Combustível", type: "money" },
    { key: "maintenance", label: "Manutenção", type: "money" },
    { key: "tires", label: "Pneus", type: "money" },
    { key: "fines", label: "Multas", type: "money" },
    { key: "total", label: "Total do mês", type: "money" },
    { key: "share", label: "% do período", type: "percent" },
  ],
  async fetch(db, f) {
    const entries = await costEntries(db, f);
    if (!entries.length) return empty;
    const rows = monthsOf(f).map((m) => {
      const [y, mm] = m.split("-").map(Number);
      return { _m: m, month: `${MONTHS[mm - 1]}/${y}`, fuel: 0, maintenance: 0, tires: 0, fines: 0, total: 0, share: 0 } as ReportRow;
    });
    const byMonth = new Map(rows.map((r) => [r._m as string, r]));
    for (const e of entries) {
      const r = byMonth.get(e.entry_date.slice(0, 7));
      if (!r) continue;
      r[e.category] = n(r[e.category]) + n(e.amount);
      r.total = n(r.total) + n(e.amount);
    }
    const total = sum(rows, "total");
    for (const r of rows) {
      r.share = total > 0 ? n(r.total) / total : 0;
      delete r._m;
    }
    const withCost = rows.filter((r) => n(r.total) > 0);
    const top = (["fuel", "maintenance", "tires", "fines"] as const)
      .map((k) => [k, sum(rows, k)] as const)
      .sort((a, b) => b[1] - a[1])[0];
    const catLabel = { fuel: "Combustível", maintenance: "Manutenção", tires: "Pneus", fines: "Multas" };
    return {
      rows,
      totals: { fuel: sum(rows, "fuel"), maintenance: sum(rows, "maintenance"), tires: sum(rows, "tires"), fines: sum(rows, "fines"), total, share: 1 },
      summary: [
        { label: "Custo total no período", value: total, type: "money" },
        { label: "Média mensal", value: ratio(total, withCost.length || 1), type: "money" },
        { label: "Maior categoria", value: `${catLabel[top[0]]} (${total > 0 ? Math.round((100 * top[1]) / total) : 0}%)`, type: "text" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Pneus                                                               */
/* ------------------------------------------------------------------ */

const tiresInventory: ReportDefinition = {
  id: "pneus",
  group: "Pneus",
  title: "Inventário de pneus",
  description: "Situação atual de cada pneu: veículo/posição, sulco, km rodados, custo total e CPK.",
  usesPeriod: false,
  columns: [
    { key: "fire", label: "Nº de fogo", type: "text", width: 10 },
    { key: "serial", label: "Série", type: "text", width: 14 },
    { key: "brand", label: "Marca/modelo", type: "text", width: 20 },
    { key: "size", label: "Medida", type: "text", width: 13 },
    { key: "status", label: "Situação", type: "text", width: 13 },
    { key: "plate", label: "Veículo", type: "text", width: 10 },
    { key: "position", label: "Posição", type: "text", width: 8 },
    { key: "tread", label: "Sulco (mm)", type: "decimal" },
    { key: "life", label: "Vida útil", type: "percent" },
    { key: "retreads", label: "Recapes", type: "number" },
    { key: "km", label: "Km rodados", type: "km" },
    { key: "cost", label: "Custo total", type: "money" },
    { key: "cpk", label: "CPK (R$/km)", type: "money4" },
    { key: "alert", label: "Alerta", type: "text", width: 16 },
  ],
  async fetch(db, f) {
    const data = await fetchAll<Row>((a, b) => {
      let q = db
        .from("tire_stats")
        .select("id, serial_number, fire_number, brand, model, size, status, vehicle_id, vehicle_plate, position, current_tread_mm, tread_life_pct, retread_count, km_total, total_cost, cpk, near_limit, irregular_wear, branch_id")
        .order("fire_number", { nullsFirst: false })
        .order("serial_number")
        .range(a, b);
      if (f.vehicleId) q = q.eq("vehicle_id", f.vehicleId);
      if (f.branchId) q = q.eq("branch_id", f.branchId);
      return q;
    });
    if (!data.length) return empty;
    const rows: ReportRow[] = data.map((t) => ({
      fire: (t.fire_number as string) ?? "—",
      serial: t.serial_number as string,
      brand: [t.brand, t.model].filter(Boolean).join(" "),
      size: t.size as string,
      status: label(tireStatusLabels, t.status),
      plate: t.vehicle_plate ? formatPlate(t.vehicle_plate as string) : "—",
      position: (t.position as string) ?? "—",
      tread: nOrNull(t.current_tread_mm),
      life: t.tread_life_pct === null ? null : n(t.tread_life_pct) / 100,
      retreads: n(t.retread_count),
      km: n(t.km_total),
      cost: n(t.total_cost),
      cpk: nOrNull(t.cpk),
      alert: [t.near_limit ? "Sulco no limite" : null, t.irregular_wear ? "Desgaste irregular" : null].filter(Boolean).join(", ") || "—",
    }));
    const active = data.filter((t) => t.status !== "discarded");
    const cpks = rows.map((r) => r.cpk).filter((v): v is number => typeof v === "number");
    return {
      rows,
      totals: { km: sum(rows, "km"), cost: sum(rows, "cost"), cpk: ratio(sum(rows, "cost"), sum(rows, "km")) },
      summary: [
        { label: "Pneus cadastrados", value: rows.length, type: "number" },
        { label: "Instalados", value: data.filter((t) => t.status === "installed").length, type: "number" },
        { label: "Em estoque", value: data.filter((t) => t.status === "stock").length, type: "number" },
        { label: "Sulco no limite (ativos)", value: active.filter((t) => t.near_limit).length, type: "number" },
        { label: "Investimento total", value: sum(rows, "cost"), type: "money" },
        { label: "CPK médio", value: cpks.length ? cpks.reduce((a, b) => a + b, 0) / cpks.length : null, type: "money4" },
      ],
    };
  },
};

const tireMovements: ReportDefinition = {
  id: "pneus-movimentacoes",
  group: "Pneus",
  title: "Movimentações de pneus",
  description: "Instalações, remoções, rodízios, recapagens, consertos e descartes no período.",
  usesPeriod: true,
  columns: [
    { key: "date", label: "Data", type: "datetime", width: 16 },
    { key: "type", label: "Movimentação", type: "text", width: 20 },
    { key: "tire", label: "Pneu", type: "text", width: 20 },
    { key: "from", label: "Origem", type: "text", width: 16 },
    { key: "to", label: "Destino", type: "text", width: 16 },
    { key: "odometer", label: "Hodômetro", type: "km" },
    { key: "km_run", label: "Km no ciclo", type: "km" },
    { key: "cost", label: "Custo", type: "money" },
    { key: "provider", label: "Fornecedor", type: "text", width: 18 },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const { start, endExclusive } = periodBounds(f);
    const data = await fetchAll<Row>((a, b) =>
      db
        .from("tire_movements")
        .select("id, type, from_vehicle_id, to_vehicle_id, from_position, to_position, vehicle_odometer, km_run, cost, provider, moved_at, tires(serial_number, fire_number, branch_id)")
        .gte("moved_at", start)
        .lt("moved_at", endExclusive)
        .order("moved_at")
        .range(a, b),
    );
    const filtered = data.filter((m) => {
      if (!f.vehicleId && !f.branchId) return true;
      if (s.inScope(m.from_vehicle_id) || s.inScope(m.to_vehicle_id)) return true;
      const tire = embedded<{ branch_id: string | null }>(m.tires);
      return !f.vehicleId && !!f.branchId && tire?.branch_id === f.branchId;
    });
    if (!filtered.length) return empty;
    const where = (vid: unknown, pos: unknown) => (vid ? `${plateOf(s, vid)}${pos ? ` · ${pos}` : ""}` : "Estoque");
    const rows: ReportRow[] = filtered.map((m) => {
      const tire = embedded<{ serial_number: string; fire_number: string | null }>(m.tires);
      return {
        date: m.moved_at as string,
        type: label(tireMovementLabels, m.type),
        tire: tire ? (tire.fire_number ? `${tire.fire_number} (${tire.serial_number})` : tire.serial_number) : "—",
        from: where(m.from_vehicle_id, m.from_position),
        to: where(m.to_vehicle_id, m.to_position),
        odometer: nOrNull(m.vehicle_odometer),
        km_run: nOrNull(m.km_run),
        cost: n(m.cost),
        provider: (m.provider as string) || "—",
      };
    });
    const count = (t: string) => filtered.filter((m) => m.type === t).length;
    return {
      rows,
      totals: { km_run: sum(rows, "km_run"), cost: sum(rows, "cost") },
      summary: [
        { label: "Movimentações", value: rows.length, type: "number" },
        { label: "Instalações", value: count("install"), type: "number" },
        { label: "Rodízios", value: count("rotate"), type: "number" },
        { label: "Recapagens enviadas", value: count("send_retread"), type: "number" },
        { label: "Descartes", value: count("discard"), type: "number" },
        { label: "Custo dos serviços", value: sum(rows, "cost"), type: "money" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Multas                                                              */
/* ------------------------------------------------------------------ */

const fines: ReportDefinition = {
  id: "multas",
  group: "Multas",
  title: "Multas de trânsito",
  description: "Infrações do período com condutor, órgão autuador, valores e situação de pagamento.",
  usesPeriod: true,
  columns: [
    { key: "date", label: "Data/hora", type: "datetime", width: 16 },
    { key: "ait", label: "Auto (AIT)", type: "text", width: 14 },
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "driver", label: "Condutor", type: "text", width: 20 },
    { key: "authority", label: "Órgão", type: "text", width: 12 },
    { key: "description", label: "Infração", type: "text", width: 32 },
    { key: "severity", label: "Gravidade", type: "text", width: 11 },
    { key: "points", label: "Pontos", type: "number" },
    { key: "amount", label: "Valor", type: "money" },
    { key: "paid", label: "Valor pago", type: "money" },
    { key: "due", label: "Vencimento", type: "date" },
    { key: "status", label: "Pagamento", type: "text", width: 12 },
    { key: "indication", label: "Indicação", type: "text", width: 18 },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const { start, endExclusive } = periodBounds(f);
    const data = await fetchAll<Row>((a, b) =>
      scoped(
        db
          .from("fines")
          .select("id, plate, vehicle_id, ait_number, authority, description, severity, points, amount, paid_amount, due_date, payment_status, indication_status, infraction_at, drivers(name)")
          .gte("infraction_at", start)
          .lt("infraction_at", endExclusive)
          .order("infraction_at")
          .range(a, b),
        s,
      ),
    );
    if (!data.length) return empty;
    const rows: ReportRow[] = data.map((x) => ({
      date: x.infraction_at as string,
      ait: x.ait_number as string,
      plate: formatPlate(x.plate as string),
      driver: embedded<{ name: string }>(x.drivers)?.name ?? "Não identificado",
      authority: x.authority as string,
      description: x.description as string,
      severity: label(fineSeverityLabels, x.severity),
      points: nOrNull(x.points),
      amount: n(x.amount),
      paid: x.payment_status === "paid" ? n(x.paid_amount ?? x.amount) : null,
      due: (x.due_date as string) ?? null,
      status: label(finePaymentLabels, x.payment_status),
      indication: label(fineIndicationLabels, x.indication_status),
    }));
    const open = data.filter((x) => x.payment_status === "pending" || x.payment_status === "contested");
    return {
      rows,
      totals: { points: sum(rows, "points"), amount: sum(rows, "amount"), paid: sum(rows, "paid") },
      summary: [
        { label: "Multas no período", value: rows.length, type: "number" },
        { label: "Valor total autuado", value: sum(rows, "amount"), type: "money" },
        { label: "Total pago", value: sum(rows, "paid"), type: "money" },
        { label: "Em aberto (pendente/recurso)", value: open.reduce((a, x) => a + n(x.amount), 0), type: "money" },
        { label: "Multas em aberto", value: open.length, type: "number" },
        { label: "Pontos na CNH", value: sum(rows, "points"), type: "number" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Manutenção                                                          */
/* ------------------------------------------------------------------ */

const workOrders: ReportDefinition = {
  id: "manutencao",
  group: "Manutenção",
  title: "Ordens de serviço",
  description: "OS abertas no período com tipo, situação e custos de mão de obra, peças e outros.",
  usesPeriod: true,
  columns: [
    { key: "number", label: "OS", type: "number", width: 7 },
    { key: "opened", label: "Abertura", type: "date" },
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "type", label: "Tipo", type: "text", width: 11 },
    { key: "priority", label: "Prioridade", type: "text", width: 10 },
    { key: "status", label: "Situação", type: "text", width: 15 },
    { key: "problem", label: "Descrição", type: "text", width: 32 },
    { key: "workshop", label: "Oficina/responsável", type: "text", width: 18 },
    { key: "completed", label: "Conclusão", type: "date" },
    { key: "labor", label: "Mão de obra", type: "money" },
    { key: "parts", label: "Peças", type: "money" },
    { key: "other", label: "Outros", type: "money" },
    { key: "total", label: "Total", type: "money" },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const { start, endExclusive } = periodBounds(f);
    const data = await fetchAll<Row>((a, b) =>
      scoped(
        db
          .from("work_orders")
          .select("id, number, vehicle_id, type, priority, status, problem_description, workshop, responsible_name, opened_at, completed_at, labor_cost, parts_cost, other_cost, total_cost")
          .gte("opened_at", start)
          .lt("opened_at", endExclusive)
          .order("number")
          .range(a, b),
        s,
      ),
    );
    if (!data.length) return empty;
    const rows: ReportRow[] = data.map((w) => ({
      number: n(w.number),
      opened: localDate(w.opened_at),
      plate: plateOf(s, w.vehicle_id),
      type: label(workOrderTypeLabels, w.type),
      priority: label(workOrderPriorityLabels, w.priority),
      status: label(workOrderStatusLabels, w.status),
      problem: w.problem_description as string,
      workshop: [w.workshop, w.responsible_name].filter(Boolean).join(" · ") || "—",
      completed: localDate(w.completed_at),
      labor: n(w.labor_cost),
      parts: n(w.parts_cost),
      other: n(w.other_cost),
      total: w.status === "cancelled" ? 0 : n(w.total_cost),
    }));
    const valid = data.filter((w) => w.status !== "cancelled");
    const done = data.filter((w) => w.status === "completed");
    const t = (k: string) => valid.reduce((a, w) => a + n(w[k]), 0);
    return {
      rows,
      totals: { labor: t("labor_cost"), parts: t("parts_cost"), other: t("other_cost"), total: t("total_cost") },
      summary: [
        { label: "OS abertas no período", value: rows.length, type: "number" },
        { label: "Concluídas", value: done.length, type: "number" },
        { label: "Em andamento", value: data.filter((w) => ["open", "in_progress", "waiting_parts"].includes(String(w.status))).length, type: "number" },
        { label: "Preventivas / corretivas", value: `${data.filter((w) => w.type === "preventive").length} / ${data.filter((w) => w.type === "corrective").length}`, type: "text" },
        { label: "Custo total (sem canceladas)", value: t("total_cost"), type: "money" },
        { label: "Custo médio por OS", value: ratio(t("total_cost"), valid.length), type: "money" },
      ],
    };
  },
};

const dueLabels: Record<string, string> = { overdue: "Vencida", due_soon: "Vence em breve", ok: "Em dia" };

const preventive: ReportDefinition = {
  id: "preventivas",
  group: "Manutenção",
  title: "Situação das preventivas",
  description: "Planos de manutenção preventiva ativos com última execução, próximo vencimento e situação.",
  usesPeriod: false,
  columns: [
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "name", label: "Plano", type: "text", width: 26 },
    { key: "category", label: "Categoria", type: "text", width: 14 },
    { key: "interval", label: "Intervalo", type: "text", width: 18 },
    { key: "last_km", label: "Última (km)", type: "km" },
    { key: "last_date", label: "Última (data)", type: "date" },
    { key: "current_km", label: "Km atual", type: "km" },
    { key: "next_km", label: "Próxima (km)", type: "km" },
    { key: "next_date", label: "Próxima (data)", type: "date" },
    { key: "remaining", label: "Km restantes", type: "km" },
    { key: "status", label: "Situação", type: "text", width: 14 },
  ],
  async fetch(db, f) {
    const data = await fetchAll<Row>((a, b) => {
      let q = db
        .from("maintenance_plan_status")
        .select("id, vehicle_id, plate, name, category, interval_km, interval_days, last_done_km, last_done_at, current_km, next_due_km, next_due_date, due_status, branch_id")
        .order("plate")
        .order("name")
        .range(a, b);
      if (f.vehicleId) q = q.eq("vehicle_id", f.vehicleId);
      if (f.branchId) q = q.eq("branch_id", f.branchId);
      return q;
    });
    if (!data.length) return empty;
    const order = { overdue: 0, due_soon: 1, ok: 2 } as Record<string, number>;
    data.sort((a, b) => (order[String(a.due_status)] ?? 3) - (order[String(b.due_status)] ?? 3));
    const rows: ReportRow[] = data.map((p) => ({
      plate: formatPlate(p.plate as string),
      name: p.name as string,
      category: label(maintenanceCategoryLabels, p.category),
      interval: [p.interval_km ? `${Number(p.interval_km).toLocaleString("pt-BR")} km` : null, p.interval_days ? `${p.interval_days} dias` : null]
        .filter(Boolean)
        .join(" ou "),
      last_km: nOrNull(p.last_done_km),
      last_date: (p.last_done_at as string) ?? null,
      current_km: nOrNull(p.current_km),
      next_km: nOrNull(p.next_due_km),
      next_date: (p.next_due_date as string) ?? null,
      remaining: p.next_due_km !== null && p.next_due_km !== undefined ? n(p.next_due_km) - n(p.current_km) : null,
      status: dueLabels[String(p.due_status)] ?? String(p.due_status),
    }));
    const c = (st: string) => data.filter((p) => p.due_status === st).length;
    return {
      rows,
      summary: [
        { label: "Planos ativos", value: rows.length, type: "number" },
        { label: "Vencidos", value: c("overdue"), type: "number" },
        { label: "Vencem em breve", value: c("due_soon"), type: "number" },
        { label: "Em dia", value: c("ok"), type: "number" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Abastecimento                                                       */
/* ------------------------------------------------------------------ */

async function fuelRows(db: Db, f: ReportFilters, s: Scope) {
  const { start, endExclusive } = periodBounds(f);
  return fetchAll<Row>((a, b) =>
    scoped(
      db
        .from("fuel_entries")
        .select("id, vehicle_id, fueled_at, odometer_km, liters, price_per_liter, total_amount, fuel_type, station, city, distance_km, km_per_liter, cost_per_km, flags, drivers(name)")
        .gte("fueled_at", start)
        .lt("fueled_at", endExclusive)
        .order("fueled_at")
        .range(a, b),
      s,
    ),
  );
}

const fuel: ReportDefinition = {
  id: "abastecimento",
  group: "Abastecimento",
  title: "Abastecimentos",
  description: "Lançamentos do período com litros, valores, km/L, custo por km e divergências detectadas.",
  usesPeriod: true,
  columns: [
    { key: "date", label: "Data/hora", type: "datetime", width: 16 },
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "driver", label: "Motorista", type: "text", width: 18 },
    { key: "station", label: "Posto", type: "text", width: 20 },
    { key: "fuel", label: "Combustível", type: "text", width: 11 },
    { key: "odometer", label: "Hodômetro", type: "km" },
    { key: "liters", label: "Litros", type: "liters" },
    { key: "price", label: "R$/L", type: "money4" },
    { key: "total", label: "Valor", type: "money" },
    { key: "distance", label: "Km rodados", type: "km" },
    { key: "kml", label: "Km/L", type: "decimal" },
    { key: "cpk", label: "R$/km", type: "money4" },
    { key: "flags", label: "Divergências", type: "text", width: 30 },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const data = await fuelRows(db, f, s);
    if (!data.length) return empty;
    const rows: ReportRow[] = data.map((e) => ({
      date: e.fueled_at as string,
      plate: plateOf(s, e.vehicle_id),
      driver: embedded<{ name: string }>(e.drivers)?.name ?? "—",
      station: [e.station, e.city].filter(Boolean).join(" · ") || "—",
      fuel: label(fuelTypeLabels, e.fuel_type),
      odometer: n(e.odometer_km),
      liters: n(e.liters),
      price: n(e.price_per_liter),
      total: n(e.total_amount),
      distance: nOrNull(e.distance_km),
      kml: nOrNull(e.km_per_liter),
      cpk: nOrNull(e.cost_per_km),
      flags: ((e.flags as string[]) ?? []).map((x) => fuelFlagLabels[x] ?? x).join("; ") || "—",
    }));
    const liters = sum(rows, "liters");
    const total = sum(rows, "total");
    const withKm = rows.filter((r) => r.distance !== null && r.kml !== null);
    const dist = sum(withKm, "distance");
    const litersKm = sum(withKm, "liters");
    const costKm = sum(withKm, "total");
    return {
      rows,
      totals: { liters, total, distance: sum(rows, "distance"), price: ratio(total, liters), kml: ratio(dist, litersKm), cpk: ratio(costKm, dist) },
      summary: [
        { label: "Abastecimentos", value: rows.length, type: "number" },
        { label: "Litros abastecidos", value: liters, type: "liters" },
        { label: "Valor total", value: total, type: "money" },
        { label: "Preço médio por litro", value: ratio(total, liters), type: "money4" },
        { label: "Consumo médio", value: ratio(dist, litersKm), type: "decimal" },
        { label: "Lançamentos com divergência", value: data.filter((e) => ((e.flags as string[]) ?? []).length > 0).length, type: "number" },
      ],
    };
  },
};

const consumption: ReportDefinition = {
  id: "consumo",
  group: "Abastecimento",
  title: "Consumo por veículo",
  description: "Km rodados, litros, km/L e R$/km de cada veículo comparados ao consumo esperado.",
  usesPeriod: true,
  columns: [
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "vehicle", label: "Veículo", type: "text", width: 24 },
    { key: "count", label: "Abastecimentos", type: "number" },
    { key: "liters", label: "Litros", type: "liters" },
    { key: "total", label: "Valor", type: "money" },
    { key: "km", label: "Km rodados", type: "km" },
    { key: "kml", label: "Km/L", type: "decimal" },
    { key: "expected", label: "Km/L esperado", type: "decimal" },
    { key: "deviation", label: "Desvio", type: "percent" },
    { key: "cpk", label: "R$/km", type: "money4" },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const data = await fuelRows(db, f, s);
    if (!data.length) return empty;
    const acc = new Map<string, { count: number; liters: number; total: number; km: number; litersKm: number; costKm: number }>();
    for (const e of data) {
      const id = e.vehicle_id as string;
      const a = acc.get(id) ?? { count: 0, liters: 0, total: 0, km: 0, litersKm: 0, costKm: 0 };
      a.count++;
      a.liters += n(e.liters);
      a.total += n(e.total_amount);
      if (e.distance_km !== null && e.km_per_liter !== null) {
        a.km += n(e.distance_km);
        a.litersKm += n(e.liters);
        a.costKm += n(e.total_amount);
      }
      acc.set(id, a);
    }
    const rows: ReportRow[] = [...acc.entries()]
      .map(([id, a]) => {
        const v = s.map.get(id);
        const kml = ratio(a.km, a.litersKm);
        const expected = v?.expected_km_per_l ? Number(v.expected_km_per_l) : null;
        return {
          plate: plateOf(s, id),
          vehicle: vehicleName(v),
          count: a.count,
          liters: a.liters,
          total: a.total,
          km: a.km,
          kml,
          expected,
          deviation: kml !== null && expected ? kml / expected - 1 : null,
          cpk: ratio(a.costKm, a.km),
        };
      })
      .sort((a, b) => String(a.plate).localeCompare(String(b.plate)));
    const all = [...acc.values()];
    const km = all.reduce((x, a) => x + a.km, 0);
    const lk = all.reduce((x, a) => x + a.litersKm, 0);
    const ck = all.reduce((x, a) => x + a.costKm, 0);
    const below = rows.filter((r) => typeof r.deviation === "number" && r.deviation < -0.1).length;
    return {
      rows,
      totals: { count: sum(rows, "count"), liters: sum(rows, "liters"), total: sum(rows, "total"), km, kml: ratio(km, lk), cpk: ratio(ck, km) },
      summary: [
        { label: "Km rodados (com medição)", value: km, type: "km" },
        { label: "Consumo médio da frota", value: ratio(km, lk), type: "decimal" },
        { label: "Custo médio por km", value: ratio(ck, km), type: "money4" },
        { label: "Veículos >10% abaixo do esperado", value: below, type: "number" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Checklists                                                          */
/* ------------------------------------------------------------------ */

const checklists: ReportDefinition = {
  id: "checklists",
  group: "Checklists",
  title: "Checklists realizados",
  description: "Inspeções de saída/retorno no período, problemas encontrados e OS geradas.",
  usesPeriod: true,
  columns: [
    { key: "date", label: "Data/hora", type: "datetime", width: 16 },
    { key: "kind", label: "Tipo", type: "text", width: 12 },
    { key: "plate", label: "Placa", type: "text", width: 10 },
    { key: "driver", label: "Motorista", type: "text", width: 22 },
    { key: "odometer", label: "Hodômetro", type: "km" },
    { key: "issues", label: "Problemas", type: "number" },
    { key: "critical", label: "Item crítico", type: "text", width: 11 },
    { key: "work_order", label: "OS gerada", type: "text", width: 10 },
    { key: "notes", label: "Observações", type: "text", width: 30 },
  ],
  async fetch(db, f) {
    const s = await vehicleScope(db, f);
    const { start, endExclusive } = periodBounds(f);
    const data = await fetchAll<Row>((a, b) =>
      scoped(
        db
          .from("checklists")
          .select("id, kind, vehicle_id, driver_name, odometer_km, performed_at, issues_count, has_critical_issue, work_order_id, notes")
          .gte("performed_at", start)
          .lt("performed_at", endExclusive)
          .order("performed_at")
          .range(a, b),
        s,
      ),
    );
    if (!data.length) return empty;
    const woIds = [...new Set(data.map((c) => c.work_order_id).filter(Boolean) as string[])];
    const woNumbers = new Map<string, number>();
    for (let i = 0; i < woIds.length; i += 200) {
      const { data: wos } = await db.from("work_orders").select("id, number").in("id", woIds.slice(i, i + 200));
      for (const w of wos ?? []) woNumbers.set(w.id, w.number);
    }
    const rows: ReportRow[] = data.map((c) => ({
      date: c.performed_at as string,
      kind: label(checklistKindLabels, c.kind),
      plate: plateOf(s, c.vehicle_id),
      driver: c.driver_name as string,
      odometer: nOrNull(c.odometer_km),
      issues: n(c.issues_count),
      critical: c.has_critical_issue ? "Sim" : "Não",
      work_order: c.work_order_id ? (woNumbers.has(c.work_order_id as string) ? `#${woNumbers.get(c.work_order_id as string)}` : "Sim") : "—",
      notes: (c.notes as string) || "—",
    }));
    const withIssues = data.filter((c) => n(c.issues_count) > 0).length;
    return {
      rows,
      totals: { issues: sum(rows, "issues") },
      summary: [
        { label: "Checklists realizados", value: rows.length, type: "number" },
        { label: "Com problemas", value: withIssues, type: "number" },
        { label: "Com item crítico", value: data.filter((c) => c.has_critical_issue).length, type: "number" },
        { label: "OS geradas", value: data.filter((c) => c.work_order_id).length, type: "number" },
        { label: "Taxa de conformidade", value: rows.length ? 1 - withIssues / rows.length : null, type: "percent" },
      ],
    };
  },
};

/* ------------------------------------------------------------------ */

export const REPORTS: ReportDefinition[] = [
  costsByVehicle,
  monthlyCosts,
  tiresInventory,
  tireMovements,
  fines,
  workOrders,
  preventive,
  fuel,
  consumption,
  checklists,
];

export const REPORT_GROUPS: ReportGroup[] = ["Custos", "Pneus", "Multas", "Manutenção", "Abastecimento", "Checklists"];

export const getReport = (id: string) => REPORTS.find((r) => r.id === id);
