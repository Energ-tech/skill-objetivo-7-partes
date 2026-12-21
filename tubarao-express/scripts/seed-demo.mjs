#!/usr/bin/env node
/**
 * Cria (ou recria) a EMPRESA DE DEMONSTRAÇÃO da Tubarão Express.
 *
 * - A empresa é marcada com is_demo = true e o sistema exibe a faixa
 *   "AMBIENTE DE DEMONSTRAÇÃO" para todos os usuários dela.
 * - Os dados são fictícios e ficam isolados das empresas reais (RLS).
 *
 * Uso:
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   DEMO_EMAIL=demo@tubaraoexpress.com.br DEMO_PASSWORD='Demo@2026' \
 *   node scripts/seed-demo.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_EMAIL = process.env.DEMO_EMAIL ?? process.env.NEXT_PUBLIC_DEMO_EMAIL ?? "demo@tubaraoexpress.com.br";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? process.env.NEXT_PUBLIC_DEMO_PASSWORD;
if (!url || !key || !DEMO_PASSWORD) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DEMO_PASSWORD.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// ---------- utilidades ----------
let seed = 20261221;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const between = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const DAY = 86400000;
const now = Date.now();
const daysAgo = (d) => new Date(now - d * DAY);
const iso = (d) => d.toISOString();
const isoDate = (d) => d.toISOString().slice(0, 10);

async function must(promise, label) {
  const { data, error } = await promise;
  if (error) {
    console.error(`Erro em ${label}:`, error.message, error.details ?? "");
    process.exit(1);
  }
  return data;
}

// ---------- 1. usuário e empresa ----------
async function deleteCompany(id) {
  // Ordem respeita as chaves estrangeiras com ON DELETE RESTRICT
  for (const t of ["checklists", "fuel_entries", "work_orders"]) await must(db.from(t).delete().eq("company_id", id), `limpar ${t}`);
  await must(db.from("companies").delete().eq("id", id), "excluir empresa demo");
}

async function resetDemo() {
  // Empresas de demonstração órfãs (de execuções interrompidas)
  const { data: demos } = await db.from("companies").select("id, profiles(id)").eq("is_demo", true);
  for (const c of demos ?? []) if (!c.profiles?.length) await deleteCompany(c.id);
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  const existing = list?.users?.find((u) => u.email === DEMO_EMAIL);
  if (existing) {
    const { data: prof } = await db.from("profiles").select("company_id").eq("id", existing.id).maybeSingle();
    if (prof?.company_id) {
      const { data: comp } = await db.from("companies").select("is_demo").eq("id", prof.company_id).single();
      if (!comp?.is_demo) {
        console.error("O e-mail de demonstração pertence a uma empresa REAL. Abortando.");
        process.exit(1);
      }
      await deleteCompany(prof.company_id);
    }
    await db.auth.admin.deleteUser(existing.id);
  }
}

async function main() {
  console.log("Recriando empresa de demonstração…");
  await resetDemo();

  const company = await must(
    db.from("companies").insert({
      name: "Tubarão Express — Demonstração",
      trade_name: "Transportadora Demonstração",
      cnpj: null,
      city: "Curitiba",
      state: "PR",
      is_demo: true,
      plan: "demo",
    }).select().single(),
    "empresa",
  );
  const C = company.id;

  const { data: matriz } = await db.from("branches").select("id").eq("company_id", C).single();
  await db.from("branches").update({ name: "Matriz — Curitiba", city: "Curitiba", state: "PR" }).eq("id", matriz.id);
  const filial = await must(db.from("branches").insert({ company_id: C, name: "Filial — Joinville", city: "Joinville", state: "SC" }).select().single(), "filial");
  const branches = [matriz.id, filial.id];

  const user = await must(
    db.auth.admin.createUser({ email: DEMO_EMAIL, password: DEMO_PASSWORD, email_confirm: true, user_metadata: { full_name: "Gestor Demonstração" } }),
    "usuário demo",
  );
  await must(db.from("profiles").insert({ id: user.user.id, company_id: C, full_name: "Gestor Demonstração", email: DEMO_EMAIL, role: "admin", branch_id: matriz.id }), "perfil");

  // ---------- 2. motoristas ----------
  const driverNames = ["Carlos Eduardo Souza", "João Batista Lima", "Marcos Antônio Pereira", "Rafael Oliveira Santos", "Anderson Luiz Ferreira", "Paulo Henrique Costa", "Diego Martins Rocha", "Ricardo Alves Nunes"];
  const drivers = await must(
    db.from("drivers").insert(
      driverNames.map((name, i) => ({
        company_id: C,
        branch_id: branches[i % 2],
        name,
        cnh_number: String(10000000000 + i * 7919),
        cnh_category: "E",
        cnh_expiry: isoDate(new Date(now + (i === 2 ? 12 : 200 + i * 90) * DAY)),
        phone: `(41) 9${String(8000 + i * 37).padStart(4, "0")}-${String(1000 + i * 113).slice(0, 4)}`,
      })),
    ).select(),
    "motoristas",
  );

  // ---------- 3. veículos ----------
  const POS_TRACTOR = ["DE", "DD", "TE1E", "TE1I", "TD1I", "TD1E", "TE2E", "TE2I", "TD2I", "TD2E"];
  const POS_TRAILER = ["E1E", "E1I", "D1I", "D1E", "E2E", "E2I", "D2I", "D2E", "E3E", "E3I", "D3I", "D3E"];
  const vehDefs = [
    ["RTA1E21", "tractor", "Volvo", "FH 540 6x4", 2021, 412300, 2.35],
    ["RTB2F32", "tractor", "Scania", "R 450 6x2", 2022, 298750, 2.6],
    ["RTC3G43", "tractor", "Mercedes-Benz", "Actros 2651", 2020, 521900, 2.3],
    ["RTD4H54", "tractor", "DAF", "XF 530 6x4", 2023, 156400, 2.45],
    ["RTE5J65", "tractor", "Volvo", "FH 460 6x2", 2019, 688200, 2.55],
    ["RTF6K76", "truck", "Volkswagen", "Constellation 24.280", 2021, 233100, 3.4],
    ["RCA1B11", "trailer", "Randon", "Sider 3 eixos", 2021, 0, null],
    ["RCB2C22", "trailer", "Librelato", "Graneleira 3 eixos", 2020, 0, null],
    ["RCC3D33", "trailer", "Facchini", "Baú frigorífico 3 eixos", 2022, 0, null],
    ["RCD4E44", "trailer", "Guerra", "Sider 3 eixos", 2019, 0, null],
    ["RCE5F55", "implement", "Randon", "Dolly 2 eixos", 2022, 0, null],
    ["RUA7L87", "utility", "Fiat", "Strada Endurance", 2023, 48200, 11.5],
  ];
  const vehicles = await must(
    db.from("vehicles").insert(
      vehDefs.map(([plate, type, brand, model, year, km, kml], i) => ({
        company_id: C,
        branch_id: branches[i % 3 === 2 ? 1 : 0],
        plate,
        type,
        brand,
        model,
        year_manufacture: year,
        year_model: year + 1,
        renavam: String(12345678900 + i * 3301).slice(0, 11),
        chassis: `9BW${String(i).padStart(2, "0")}${"ZZZ377VT004251".slice(0, 12)}`.slice(0, 17),
        fleet_number: String(100 + i),
        odometer_km: km,
        status: "active",
        fuel_type: type === "utility" ? "flex" : ["trailer", "implement"].includes(type) ? null : "diesel_s10",
        tank_capacity_l: type === "tractor" ? 700 : type === "truck" ? 400 : type === "utility" ? 55 : null,
        expected_km_per_l: kml,
        axle_count: type === "tractor" || type === "trailer" ? 3 : 2,
        tire_positions: type === "tractor" ? POS_TRACTOR : type === "trailer" ? POS_TRAILER : type === "truck" ? POS_TRACTOR.slice(0, 6) : [],
        acquisition_date: isoDate(new Date(`${year}-0${(i % 8) + 1}-15T12:00:00Z`)),
        acquisition_value: type === "tractor" ? 620000 + i * 15000 : type === "trailer" ? 185000 : type === "truck" ? 410000 : type === "implement" ? 72000 : 98000,
      })),
    ).select(),
    "veículos",
  );
  const V = Object.fromEntries(vehicles.map((v) => [v.plate, v]));
  const motorized = vehicles.filter((v) => ["tractor", "truck", "utility"].includes(v.type));

  // composições
  await must(
    db.from("vehicle_couplings").insert([
      { company_id: C, tractor_id: V.RTA1E21.id, trailer_id: V.RCA1B11.id, position: 1, coupled_at: iso(daysAgo(40)), uncoupled_at: null },
      { company_id: C, tractor_id: V.RTB2F32.id, trailer_id: V.RCB2C22.id, position: 1, coupled_at: iso(daysAgo(25)) },
      { company_id: C, tractor_id: V.RTC3G43.id, trailer_id: V.RCC3D33.id, position: 1, coupled_at: iso(daysAgo(60)) },
      { company_id: C, tractor_id: V.RTC3G43.id, trailer_id: V.RCE5F55.id, position: 2, coupled_at: iso(daysAgo(60)) },
      { company_id: C, tractor_id: V.RTE5J65.id, trailer_id: V.RCD4E44.id, position: 1, coupled_at: iso(daysAgo(120)), uncoupled_at: iso(daysAgo(10)) },
    ]),
    "composições",
  );

  // documentos
  const docs = [];
  for (const v of vehicles) {
    docs.push({ company_id: C, vehicle_id: v.id, doc_type: "CRLV", number: `CRLV-${v.plate}`, issue_date: "2026-03-10", expiry_date: "2027-03-31" });
    if (v.type === "tractor" || v.type === "truck")
      docs.push({ company_id: C, vehicle_id: v.id, doc_type: "Tacógrafo (INMETRO)", number: `TAC-${v.fleet_number}`, issue_date: isoDate(daysAgo(700)), expiry_date: isoDate(new Date(now + (v.plate === "RTB2F32" ? 9 : v.plate === "RTE5J65" ? -5 : 220) * DAY)) });
  }
  docs.push({ company_id: C, vehicle_id: V.RTA1E21.id, doc_type: "Seguro", number: "APÓLICE 7781-22", issue_date: isoDate(daysAgo(340)), expiry_date: isoDate(new Date(now + 25 * DAY)) });
  await must(db.from("vehicle_documents").insert(docs), "documentos");

  // ---------- 4. abastecimentos (6 meses) ----------
  const fuel = [];
  const kmTrack = {};
  const stations = ["Posto Graal BR-376", "Rede Siga Bem Joinville", "Posto Petrobras Contorno Sul", "Posto Ipiranga BR-116", "Posto Shell Régis Bittencourt"];
  for (const v of motorized) {
    const kml = Number(v.expected_km_per_l);
    let km = Number(v.odometer_km) - (v.type === "utility" ? 9000 : 62000);
    const step = v.type === "utility" ? 420 : v.type === "truck" ? 1000 : 1200;
    let day = 182;
    const drv = drivers[motorized.indexOf(v) % drivers.length];
    while (day > 1) {
      const dist = step * between(0.8, 1.2);
      km += dist;
      let realKml = kml * between(0.9, 1.08);
      if (v.plate === "RTC3G43" && day < 20) realKml = kml * 0.68; // consumo anômalo recente (alerta)
      const liters = round(dist / realKml, 1);
      const price = v.type === "utility" ? round(between(5.69, 6.29), 3) : round(between(5.79, 6.39), 3);
      fuel.push({
        company_id: C,
        vehicle_id: v.id,
        driver_id: drv.id,
        fueled_at: iso(new Date(now - day * DAY + between(7, 19) * 3600000)),
        odometer_km: Math.round(km),
        liters,
        price_per_liter: price,
        total_amount: round(liters * price, 2),
        fuel_type: v.fuel_type ?? "diesel_s10",
        station: pick(stations),
        city: pick(["Curitiba", "Joinville", "Ponta Grossa", "São José dos Pinhais"]),
        full_tank: true,
      });
      day -= v.type === "utility" ? between(5, 8) : between(3, 6);
    }
    kmTrack[v.id] = Math.round(km);
  }
  fuel.sort((a, b) => a.fueled_at.localeCompare(b.fueled_at));
  for (let i = 0; i < fuel.length; i += 100) await must(db.from("fuel_entries").insert(fuel.slice(i, i + 100)), "abastecimentos");
  // alinhar hodômetro final
  for (const [id, km] of Object.entries(kmTrack)) await db.from("vehicles").update({ odometer_km: km }).eq("id", id);
  const { data: vehNow } = await db.from("vehicles").select("id, plate, odometer_km, type, tire_positions").eq("company_id", C);
  const VN = Object.fromEntries(vehNow.map((v) => [v.id, v]));

  // ---------- 5. manutenção ----------
  const catalogDefs = [
    ["Troca de óleo do motor", "oil", 20000, 180, 1450],
    ["Troca do filtro de combustível", "filters", 20000, 180, 380],
    ["Troca do filtro de ar", "filters", 40000, 365, 520],
    ["Revisão de freios", "brakes", 30000, 180, 1850],
    ["Revisão da suspensão", "suspension", 40000, 365, 2200],
    ["Alinhamento e balanceamento", "tires", 20000, 180, 650],
    ["Revisão geral", "general", 60000, 365, 4800],
    ["Lubrificação / engraxamento", "general", 10000, 30, 220],
  ];
  const catalog = await must(
    db.from("service_catalog").insert(catalogDefs.map(([name, category, km, days, cost]) => ({ company_id: C, name, category, default_interval_km: km, default_interval_days: days, estimated_cost: cost }))).select(),
    "catálogo",
  );
  const S = Object.fromEntries(catalog.map((s) => [s.name, s]));

  const plans = [];
  for (const v of motorized.filter((x) => x.type !== "utility")) {
    const cur = kmTrack[v.id];
    const offset = { RTA1E21: 19400, RTB2F32: 8000, RTC3G43: 21500, RTD4H54: 4000, RTE5J65: 12000, RTF6K76: 18700 }[v.plate] ?? 5000;
    plans.push(
      { company_id: C, vehicle_id: v.id, service_id: S["Troca de óleo do motor"].id, name: "Troca de óleo do motor", category: "oil", interval_km: 20000, interval_days: 180, last_done_km: cur - offset, last_done_at: isoDate(daysAgo(Math.round(offset / 250))) },
      { company_id: C, vehicle_id: v.id, service_id: S["Revisão de freios"].id, name: "Revisão de freios", category: "brakes", interval_km: 30000, interval_days: 180, last_done_km: cur - Math.round(offset * 0.6), last_done_at: isoDate(daysAgo(Math.round(offset * 0.6 / 250))) },
      { company_id: C, vehicle_id: v.id, service_id: S["Revisão geral"].id, name: "Revisão geral", category: "general", interval_km: 60000, interval_days: 365, last_done_km: cur - 31000, last_done_at: isoDate(daysAgo(130)) },
    );
  }
  await must(db.from("maintenance_plans").insert(plans), "planos");

  const woDefs = [
    // [placa, tipo, status, diasAtrás, descrição, serviços [[nome, cat, custo]], peças [[nome, qtd, unit]], oficina]
    ["RTA1E21", "preventive", "completed", 150, "Revisão preventiva programada (troca de óleo e filtros).", [["Troca de óleo do motor", "oil", 450], ["Troca do filtro de combustível", "filters", 120]], [["Óleo 15W40 (L)", 38, 29.9], ["Filtro de óleo", 2, 89.5], ["Filtro de combustível", 2, 132]], "Oficina Própria — Matriz"],
    ["RTB2F32", "corrective", "completed", 132, "Vazamento de ar no circuito de freio traseiro.", [["Reparo no circuito pneumático", "brakes", 680]], [["Válvula relé", 1, 742], ["Conexão rápida 8mm", 4, 18.9]], "Diesel Center Curitiba"],
    ["RTC3G43", "preventive", "completed", 118, "Revisão de freios e alinhamento.", [["Revisão de freios", "brakes", 900], ["Alinhamento e balanceamento", "tires", 650]], [["Lona de freio (jogo)", 2, 486], ["Tambor de freio", 1, 1290]], "Freios Sul Peças e Serviços"],
    ["RTE5J65", "corrective", "completed", 101, "Superaquecimento do motor em subida de serra.", [["Diagnóstico e reparo do arrefecimento", "engine", 1350]], [["Bomba d'água", 1, 1680], ["Aditivo radiador (L)", 20, 24.5]], "Volvo Concessionária Curitiba"],
    ["RTD4H54", "preventive", "completed", 87, "Troca de óleo programada.", [["Troca de óleo do motor", "oil", 450]], [["Óleo 10W40 sintético (L)", 40, 42.9], ["Filtro de óleo", 2, 112]], "Oficina Própria — Matriz"],
    ["RTF6K76", "corrective", "completed", 74, "Embreagem patinando.", [["Substituição do kit de embreagem", "transmission", 1900]], [["Kit embreagem", 1, 5980]], "Embreagens Paraná"],
    ["RCA1B11", "corrective", "completed", 66, "Lanterna traseira e chicote danificados.", [["Reparo elétrico da carreta", "electrical", 380]], [["Lanterna traseira LED", 2, 214], ["Chicote 7 vias", 1, 389]], "Auto Elétrica Rodovia"],
    ["RTA1E21", "corrective", "completed", 52, "Ruído na suspensão dianteira.", [["Revisão da suspensão", "suspension", 1100]], [["Bucha do feixe de molas", 4, 96], ["Amortecedor dianteiro", 2, 1189]], "Diesel Center Curitiba"],
    ["RTB2F32", "preventive", "completed", 40, "Revisão geral 60 mil km.", [["Revisão geral", "general", 2400], ["Lubrificação / engraxamento", "general", 220]], [["Kit de filtros completo", 1, 1340], ["Óleo 15W40 (L)", 38, 29.9]], "Scania Concessionária Joinville"],
    ["RCC3D33", "corrective", "completed", 33, "Falha no equipamento de refrigeração do baú.", [["Manutenção do equipamento de frio", "electrical", 1600]], [["Gás refrigerante R404A (kg)", 6, 178]], "Thermo Frio Serviços"],
    ["RTE5J65", "preventive", "completed", 21, "Troca de óleo e filtros.", [["Troca de óleo do motor", "oil", 450], ["Troca do filtro de ar", "filters", 140]], [["Óleo 15W40 (L)", 36, 29.9], ["Filtro de ar", 1, 468]], "Oficina Própria — Matriz"],
    ["RTC3G43", "corrective", "in_progress", 4, "Consumo de combustível elevado nas últimas semanas — verificar bicos injetores e turbina.", [["Diagnóstico eletrônico", "engine", 350]], [], "Mercedes-Benz Concessionária"],
    ["RTD4H54", "corrective", "waiting_parts", 6, "Sensor do ABS com falha intermitente.", [["Substituição de sensor ABS", "brakes", 280]], [["Sensor ABS roda traseira", 1, 612]], "Diesel Center Curitiba"],
    ["RCD4E44", "inspection", "open", 2, "Inspeção da carreta após desengate (lonas e assoalho).", [], [], "Oficina Própria — Matriz"],
  ];
  const mechanicName = "Equipe de manutenção";
  for (const [plate, type, status, d, desc, services, parts, workshop] of woDefs) {
    const v = V[plate];
    const opened = daysAgo(d);
    const done = status === "completed";
    const labor = services.reduce((a, s) => a + s[2], 0);
    const odo = v.type === "trailer" || v.type === "implement" ? null : Math.round(kmTrack[v.id] - d * 380);
    const wo = await must(
      db.from("work_orders").insert({
        company_id: C,
        number: 0,
        vehicle_id: v.id,
        type,
        priority: type === "corrective" ? pick(["medium", "high"]) : "medium",
        status: done ? "open" : status,
        problem_description: desc,
        requested_services: services.map((s) => s[0]).join(", ") || "Inspeção geral",
        responsible_name: mechanicName,
        workshop,
        opened_at: iso(opened),
        due_at: isoDate(new Date(opened.getTime() + (status === "open" ? 1 : 3) * DAY)),
        started_at: status !== "open" ? iso(new Date(opened.getTime() + 3 * 3600000)) : null,
        odometer_km: odo,
        labor_cost: labor,
        invoice_number: done ? `NF ${40000 + Math.floor(rnd() * 9999)}` : null,
      }).select().single(),
      "OS",
    );
    if (services.length)
      await must(db.from("work_order_services").insert(services.map(([desc2, cat, cost]) => ({ company_id: C, work_order_id: wo.id, description: desc2, category: cat, cost, done, service_id: S[desc2]?.id ?? null }))), "serviços OS");
    if (parts.length)
      await must(db.from("work_order_parts").insert(parts.map(([name, quantity, unit_cost]) => ({ company_id: C, work_order_id: wo.id, name, quantity, unit_cost }))), "peças OS");
    if (done)
      await must(db.from("work_orders").update({ status: "completed", completed_at: iso(new Date(opened.getTime() + between(0.5, 2.5) * DAY)), solution_notes: "Serviço executado e veículo testado." }).eq("id", wo.id), "concluir OS");
  }

  // ---------- 6. pneus ----------
  const brands = [["Michelin", "X Multi Z"], ["Pirelli", "FR85"], ["Bridgestone", "R268"], ["Goodyear", "KMax S"], ["Continental", "HSR2"]];
  const tires = [];
  let serial = 1;
  const makeTire = (extra) => {
    const [brand, model] = pick(brands);
    const price = round(between(2350, 3150), 2);
    return {
      company_id: C,
      serial_number: `TX${String(serial).padStart(5, "0")}`,
      fire_number: String(1000 + serial++),
      brand,
      model,
      size: "295/80R22.5",
      dot: `${String(Math.floor(between(10, 50))).padStart(2, "0")}${pick(["23", "24", "25"])}`,
      purchase_date: isoDate(daysAgo(between(200, 600))),
      purchase_value: price,
      supplier: pick(["Pneus Paraná Distribuidora", "Rede Truck Pneus", "BS Colway Curitiba"]),
      initial_tread_mm: 18,
      min_tread_mm: 3,
      recommended_pressure_psi: 110,
      max_retreads: 2,
      expected_life_km: 150000,
      status: "stock",
      vehicle_id: null,
      position: null,
      installed_odometer: null,
      km_initial: 0,
      km_accumulated: 0,
      retread_count: 0,
      current_tread_mm: 18,
      branch_id: null,
      discarded_at: null,
      discard_reason: null,
      ...extra,
    };
  };
  for (const v of vehNow.filter((x) => x.tire_positions?.length && x.type !== "utility")) {
    const odo = Number(v.odometer_km);
    for (const pos of v.tire_positions) {
      const installedAgo = Math.round(between(20000, 70000));
      const kmRun = installedAgo;
      let tread = round(18 - (kmRun / 150000) * 15 * between(0.85, 1.15), 1);
      if (v.plate === "RTE5J65" && pos === "DE") tread = 3.6; // próximo do limite
      if (v.plate === "RCB2C22" && pos === "E2E") tread = 2.8; // abaixo do limite
      tires.push(makeTire({ status: "installed", vehicle_id: v.id, position: pos, installed_odometer: v.type === "trailer" || v.type === "implement" ? odo : odo - installedAgo, km_initial: v.type === "trailer" ? kmRun : 0, current_tread_mm: tread, branch_id: matriz.id }));
    }
  }
  for (let i = 0; i < 9; i++) tires.push(makeTire({ status: "stock", current_tread_mm: i < 6 ? 18 : 12.5, branch_id: branches[i % 2], retread_count: i < 6 ? 0 : 1, km_accumulated: i < 6 ? 0 : 88000 }));
  tires.push(makeTire({ status: "retreading", current_tread_mm: 2.9, retread_count: 0, km_accumulated: 131000 }));
  tires.push(makeTire({ status: "maintenance", current_tread_mm: 9.5, km_accumulated: 61000 }));
  tires.push(makeTire({ status: "discarded", current_tread_mm: 2.1, retread_count: 2, km_accumulated: 298000, discarded_at: iso(daysAgo(30)), discard_reason: "Carcaça danificada (corte lateral)" }));
  const insertedTires = await must(db.from("tires").insert(tires).select(), "pneus");

  const movs = [];
  const insps = [];
  for (const t of insertedTires) {
    movs.push({ company_id: C, tire_id: t.id, type: "purchase", cost: 0, moved_at: iso(new Date(`${t.purchase_date}T12:00:00Z`)), notes: "Cadastro inicial" });
    if (t.status === "installed") {
      movs.push({ company_id: C, tire_id: t.id, type: "install", to_vehicle_id: t.vehicle_id, to_position: t.position, vehicle_odometer: t.installed_odometer, moved_at: iso(daysAgo(between(60, 160))) });
      const tread = Number(t.current_tread_mm);
      const irregular = rnd() < 0.08;
      const outer = irregular ? round(tread + 2.4, 1) : round(tread + between(0, 0.6), 1);
      insps.push({ company_id: C, tire_id: t.id, vehicle_id: t.vehicle_id, position: t.position, inspected_at: iso(daysAgo(between(2, 25))), tread_outer_mm: outer, tread_center_mm: round(tread + between(0, 0.5), 1), tread_inner_mm: tread, tread_mm: tread, pressure_psi: rnd() < 0.07 ? 88 : round(between(104, 114), 0), irregular_wear: irregular, vehicle_odometer: Number(VN[t.vehicle_id].odometer_km) });
    }
    if (t.status === "retreading") movs.push({ company_id: C, tire_id: t.id, type: "send_retread", cost: 0, provider: "Recapadora Vipal Curitiba", moved_at: iso(daysAgo(6)) });
    if (t.status === "maintenance") movs.push({ company_id: C, tire_id: t.id, type: "send_repair", cost: 0, provider: "Borracharia Rodovia", moved_at: iso(daysAgo(3)) });
    if (t.retread_count > 0 && t.status === "stock") movs.push({ company_id: C, tire_id: t.id, type: "return_retread", cost: 890, provider: "Recapadora Vipal Curitiba", moved_at: iso(daysAgo(45)) });
    if (t.status === "discarded") movs.push({ company_id: C, tire_id: t.id, type: "discard", notes: t.discard_reason, moved_at: t.discarded_at });
  }
  const MOV_DEFAULTS = { from_vehicle_id: null, to_vehicle_id: null, from_position: null, to_position: null, vehicle_odometer: null, km_run: null, cost: 0, provider: null, notes: null };
  await must(db.from("tire_movements").insert(movs.map((m) => ({ ...MOV_DEFAULTS, ...m }))), "movimentações");
  for (let i = 0; i < insps.length; i += 100) await must(db.from("tire_inspections").insert(insps.slice(i, i + 100)), "inspeções");

  // ---------- 7. multas ----------
  const fineDefs = [
    ["RTA1E21", 0, "PRF", "Transitar em velocidade superior à máxima permitida em até 20%", "BR-376 km 612", "media", 130.16, 150, "paid", "indicated"],
    ["RTB2F32", 1, "DETRAN-PR", "Avançar o sinal vermelho do semáforo", "Av. Comendador Franco, Curitiba", "gravissima", 293.47, 120, "paid", "indicated"],
    ["RTC3G43", 2, "DNIT", "Transitar com excesso de peso", "BR-116 km 101 (balança)", "media", 195.23, 95, "paid", "not_required"],
    ["RTE5J65", 4, "PRF", "Deixar de manter acesa a luz baixa durante o dia em rodovia", "BR-277 km 88", "media", 130.16, 70, "contested", "indicated"],
    ["RTD4H54", 3, "DETRAN-SC", "Estacionar em local proibido", "Rua XV de Novembro, Joinville", "media", 130.16, 48, "pending", "indicated"],
    ["RTF6K76", 5, "ANTT", "Evadir-se de posto de fiscalização", "BR-101 km 34", "grave", 195.23, 30, "pending", "pending"],
    ["RTA1E21", 0, "PRF", "Ultrapassar pela contramão em linha contínua", "BR-376 km 630", "gravissima", 1467.35, 18, "pending", "pending"],
    ["RTC3G43", 6, "DETRAN-PR", "Transitar em velocidade superior à máxima permitida em mais de 20% até 50%", "Linha Verde, Curitiba", "grave", 195.23, 12, "pending", "pending"],
    ["RUA7L87", 7, "Prefeitura de Curitiba", "Estacionar em vaga de carga e descarga fora do horário", "Rua Marechal Deodoro", "leve", 88.38, 60, "pending", "not_required"],
  ];
  const pts = { leve: 3, media: 4, grave: 5, gravissima: 7 };
  const fines = fineDefs.map(([plate, di, authority, description, location, severity, amount, d, payment, indication], i) => {
    const inf = daysAgo(d);
    const due = new Date(inf.getTime() + 45 * DAY);
    const paid = payment === "paid";
    return {
      company_id: C,
      vehicle_id: V[plate].id,
      plate,
      driver_id: drivers[di].id,
      ait_number: `${authority.replace(/[^A-Z]/g, "").slice(0, 3)}${String(4410000 + i * 7331)}`,
      authority,
      infraction_code: String(7455 + i * 17),
      description,
      location,
      city: location.includes("Joinville") ? "Joinville" : "Curitiba",
      state: authority.endsWith("SC") ? "SC" : "PR",
      infraction_at: iso(inf),
      severity,
      points: pts[severity],
      amount,
      discount_amount: round(amount * 0.6, 2),
      due_date: isoDate(d === 48 ? new Date(now + 4 * DAY) : d === 30 ? new Date(now - 3 * DAY) : due),
      indication_deadline: isoDate(d === 18 ? new Date(now + 3 * DAY) : new Date(inf.getTime() + 30 * DAY)),
      payment_status: payment,
      indication_status: indication,
      paid_at: paid ? isoDate(new Date(inf.getTime() + 25 * DAY)) : null,
      paid_amount: paid ? round(amount * 0.6, 2) : null,
      payment_method: paid ? "Boleto (SNE com 40% de desconto)" : null,
      responsible_charge: i % 3 === 0 ? "driver" : "company",
    };
  });
  await must(db.from("fines").insert(fines), "multas");

  // ---------- 8. checklists ----------
  const DEF = [
    ["Pneus", "Calibragem dos pneus", true], ["Pneus", "Sulco dos pneus dentro do limite (mín. 1,6 mm)", true], ["Pneus", "Pneus sem cortes, bolhas ou avarias", true], ["Pneus", "Estepe em condições de uso"],
    ["Iluminação", "Faróis (baixo e alto)"], ["Iluminação", "Lanternas dianteiras e traseiras"], ["Iluminação", "Setas e pisca-alerta"], ["Iluminação", "Luz de freio", true],
    ["Freios", "Pedal de freio firme e eficiente", true], ["Freios", "Freio de estacionamento", true], ["Freios", "Sistema de ar sem vazamentos / pressão normal", true],
    ["Documentação", "CRLV do veículo"], ["Documentação", "CNH do motorista válida"], ["Documentação", "Registro ANTT / RNTRC"],
    ["Equipamentos obrigatórios", "Extintor de incêndio (carga e validade)"], ["Equipamentos obrigatórios", "Triângulo de sinalização"], ["Equipamentos obrigatórios", "Cintos de segurança"],
    ["Cabine e geral", "Painel sem luzes de alerta"], ["Cabine e geral", "Retrovisores"], ["Cabine e geral", "Nível de óleo do motor"], ["Cabine e geral", "Sem vazamentos aparentes"],
  ];
  const items = DEF.map(([section, label, critical], i) => ({ id: `i${String(i + 1).padStart(2, "0")}`, section, label, required: true, critical: !!critical }));
  const templates = await must(
    db.from("checklist_templates").insert([
      { company_id: C, name: "Checklist de saída", kind: "departure", items },
      { company_id: C, name: "Checklist de retorno", kind: "return", items },
    ]).select(),
    "modelos",
  );
  const cls = [];
  const issueOn = { 9: ["i08", "Lâmpada do freio esquerda queimada"], 3: ["i11", "Chiado no reservatório de ar"] };
  for (let d = 28; d >= 1; d -= 1) {
    if (d % 2) continue;
    const v = motorized[d % motorized.length];
    const drv = drivers[d % drivers.length];
    const tpl = templates[d % 4 === 0 ? 1 : 0];
    const issue = issueOn[d];
    const answers = items.map((it) => ({ item_id: it.id, section: it.section, label: it.label, critical: it.critical, status: issue && it.id === issue[0] ? "nok" : "ok", note: issue && it.id === issue[0] ? issue[1] : "" }));
    const nok = answers.filter((a) => a.status === "nok");
    cls.push({
      company_id: C,
      client_id: crypto.randomUUID(),
      template_id: tpl.id,
      template_version: 1,
      kind: tpl.kind,
      vehicle_id: v.id,
      driver_id: drv.id,
      driver_name: drv.name,
      odometer_km: Math.round(kmTrack[v.id] - d * 300),
      performed_at: iso(new Date(now - d * DAY + 6.5 * 3600000)),
      answers,
      issues_count: nok.length,
      has_critical_issue: nok.some((a) => a.critical),
      sync_status: d === 6 ? "synced" : "online",
      device_created_at: iso(new Date(now - d * DAY + 6.4 * 3600000)),
    });
  }
  for (const c of cls) await must(db.from("checklists").insert(c), "checklist");

  // ---------- 9. alertas ----------
  await must(db.rpc("refresh_alerts", { p_company: C }), "alertas");
  console.log(`Pronto! Empresa de demonstração ${C}`);
  console.log(`Login: ${DEMO_EMAIL}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
