"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  ActionError, dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors,
  zBool, zNumber, zOptDate, zOptNumber, zOptUuid, zRequired, zText, zUuid,
} from "@/lib/actions";
import type { Session } from "@/lib/auth";
import type { ActionState } from "@/lib/types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// ---------------------------------------------------------------------
// Cadastro / edição
// ---------------------------------------------------------------------
const tireSchema = z
  .object({
    serial_number: zRequired("Nº de série", 60).transform((s) => s.toUpperCase()),
    fire_number: zText(30),
    brand: zRequired("Marca", 60),
    model: zText(80),
    size: zRequired("Medida", 30)
      .transform((s) => s.toUpperCase().replace(/\s+/g, "").replace(",", "."))
      .refine((s) => /^\d{1,3}(\.\d{1,2})?(\/\d{2,3})?(R|-|ZR)?\d{2}(\.\d)?$/.test(s), "Medida inválida (ex.: 295/80R22.5 ou 11R22.5)"),
    dot: zText(20),
    purchase_date: zOptDate("Data de aquisição"),
    purchase_value: zNumber("Valor de aquisição", { min: 0, max: 1_000_000 }).default(0),
    supplier: zText(120),
    initial_tread_mm: zNumber("Sulco inicial", { min: 1, max: 40 }),
    min_tread_mm: zNumber("Sulco mínimo", { min: 1.6, max: 20 }).default(3),
    current_tread_mm: zOptNumber("Sulco atual", { min: 0, max: 40 }),
    recommended_pressure_psi: zOptNumber("Pressão recomendada", { min: 10, max: 200 }),
    max_retreads: zNumber("Máx. de recapagens", { min: 0, max: 10 }).default(2),
    expected_life_km: zOptNumber("Vida útil esperada", { min: 1000, max: 2_000_000 }),
    km_initial: zNumber("Km inicial", { min: 0, max: 5_000_000 }).default(0),
    branch_id: zOptUuid("Unidade"),
    notes: zText(2000),
  })
  .superRefine((d, ctx) => {
    if (d.min_tread_mm >= d.initial_tread_mm)
      ctx.addIssue({ code: "custom", path: ["min_tread_mm"], message: "O sulco mínimo deve ser menor que o sulco inicial" });
    if (d.current_tread_mm !== undefined && d.current_tread_mm > d.initial_tread_mm)
      ctx.addIssue({ code: "custom", path: ["current_tread_mm"], message: "O sulco atual não pode ser maior que o inicial" });
  });

function toRow(d: z.infer<typeof tireSchema>) {
  return {
    serial_number: d.serial_number,
    fire_number: d.fire_number ?? null,
    brand: d.brand,
    model: d.model ?? null,
    size: d.size,
    dot: d.dot ?? null,
    purchase_date: d.purchase_date ?? null,
    purchase_value: d.purchase_value,
    supplier: d.supplier ?? null,
    initial_tread_mm: d.initial_tread_mm,
    min_tread_mm: d.min_tread_mm,
    current_tread_mm: d.current_tread_mm ?? d.initial_tread_mm,
    recommended_pressure_psi: d.recommended_pressure_psi ?? null,
    max_retreads: d.max_retreads,
    expected_life_km: d.expected_life_km ?? null,
    km_initial: d.km_initial,
    branch_id: d.branch_id ?? null,
    notes: d.notes ?? null,
  };
}

function duplicateError(values: Record<string, string>): ActionState {
  return { ok: false, errors: { serial_number: ["Já existe um pneu com este nº de série"] }, values };
}

export async function createTire(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = tireSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("tires")
      .insert({ ...toRow(parsed.data), status: "stock", company_id: session.company.id })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return duplicateError(values);
      return { ok: false, message: dbErrorMessage(error), values };
    }
    // Movimentação de aquisição: custo 0 (o valor de compra já entra em cost_entries via tires.purchase_value).
    const { error: mErr } = await supabase.from("tire_movements").insert({
      company_id: session.company.id,
      tire_id: data.id,
      type: "purchase",
      cost: 0,
      provider: parsed.data.supplier ?? null,
      notes: "Cadastro do pneu no estoque",
      moved_at: purchaseMovedAt(parsed.data.purchase_date),
    });
    if (mErr) {
      await supabase.from("tires").delete().eq("id", data.id);
      return { ok: false, message: dbErrorMessage(mErr), values };
    }
    revalidatePath("/app/pneus");
    return { ok: true, message: "Pneu cadastrado no estoque.", redirectTo: `/app/pneus/${data.id}` };
  });
}

/** Data da aquisição (meio-dia), sem ultrapassar o momento atual. */
function purchaseMovedAt(date?: string) {
  const now = new Date();
  if (!date) return now.toISOString();
  const d = new Date(`${date}T12:00:00-03:00`);
  return (d > now ? now : d).toISOString();
}

export async function updateTire(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = tireSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { error } = await supabase.from("tires").update(toRow(parsed.data)).eq("id", id);
    if (error) {
      if (error.code === "23505") return duplicateError(values);
      return { ok: false, message: dbErrorMessage(error), values };
    }
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath(`/app/pneus/${id}`);
    revalidatePath("/app/pneus");
    return { ok: true, message: "Pneu atualizado.", redirectTo: `/app/pneus/${id}` };
  });
}

export async function deleteTire(id: string): Promise<ActionState> {
  return withPermission("tires", "delete", async () => {
    const supabase = await createClient();
    const { data: t } = await supabase.from("tires").select("status").eq("id", id).maybeSingle();
    if (!t) return { ok: false, message: "Pneu não encontrado." };
    if (t.status === "installed") return { ok: false, message: "Remova o pneu do veículo antes de excluí-lo." };
    const { error } = await supabase.from("tires").delete().eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath("/app/pneus");
    return { ok: true, message: "Pneu excluído.", redirectTo: "/app/pneus" };
  });
}

// ---------------------------------------------------------------------
// Movimentações (núcleo)
// ---------------------------------------------------------------------
type TireRow = {
  id: string;
  serial_number: string;
  status: string;
  vehicle_id: string | null;
  position: string | null;
  installed_odometer: number | null;
  km_accumulated: number;
  retread_count: number;
  max_retreads: number;
  current_tread_mm: number | null;
  min_tread_mm: number;
  updated_at: string;
};

const STATUS_PT: Record<string, string> = {
  stock: "em estoque",
  installed: "instalado",
  maintenance: "em conserto",
  retreading: "em recapagem",
  discarded: "descartado",
};

async function loadTire(supabase: Supabase, id: string, allowed: string[]): Promise<TireRow> {
  const { data } = await supabase
    .from("tires")
    .select("id, serial_number, status, vehicle_id, position, installed_odometer, km_accumulated, retread_count, max_retreads, current_tread_mm, min_tread_mm, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (!data) throw new ActionError("Pneu não encontrado.");
  if (!allowed.includes(data.status))
    throw new ActionError(`Operação não permitida: o pneu está ${STATUS_PT[data.status] ?? data.status}. Atualize a página.`);
  return {
    ...data,
    installed_odometer: data.installed_odometer === null ? null : Number(data.installed_odometer),
    km_accumulated: Number(data.km_accumulated),
    current_tread_mm: data.current_tread_mm === null ? null : Number(data.current_tread_mm),
    min_tread_mm: Number(data.min_tread_mm),
  } as TireRow;
}

type Movement = {
  type: string;
  from_vehicle_id?: string | null;
  to_vehicle_id?: string | null;
  from_position?: string | null;
  to_position?: string | null;
  vehicle_odometer?: number | null;
  km_run?: number | null;
  cost?: number;
  provider?: string | null;
  notes?: string | null;
};

/**
 * Atualiza o pneu (com trava otimista no status/updated_at) e grava as movimentações.
 * Se a gravação das movimentações falhar, o pneu volta ao estado anterior.
 */
async function applyMovement(
  supabase: Supabase,
  session: Session,
  tire: TireRow,
  patch: Record<string, unknown>,
  movements: Movement[],
): Promise<string | null> {
  const original: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) original[k] = (tire as unknown as Record<string, unknown>)[k] ?? null;

  const { data: upd, error } = await supabase
    .from("tires")
    .update(patch)
    .eq("id", tire.id)
    .eq("status", tire.status)
    .eq("updated_at", tire.updated_at)
    .select("id");
  if (error) {
    if (error.code === "23505") return "Esta posição já está ocupada por outro pneu. Atualize a página e escolha outra posição.";
    return dbErrorMessage(error);
  }
  if (!upd || upd.length === 0) return "O pneu foi alterado por outra operação. Atualize a página e tente novamente.";

  const now = new Date().toISOString();
  const { error: mErr } = await supabase.from("tire_movements").insert(
    movements.map((m) => ({
      company_id: session.company.id,
      tire_id: tire.id,
      cost: 0,
      moved_at: now,
      ...m,
    })),
  );
  if (mErr) {
    await supabase.from("tires").update(original).eq("id", tire.id);
    return dbErrorMessage(mErr);
  }
  await supabase.rpc("refresh_alerts", { p_company: null });
  return null;
}

function done(id: string, message: string, extra: string[] = []): ActionState {
  revalidatePath(`/app/pneus/${id}`);
  revalidatePath("/app/pneus");
  revalidatePath("/app/pneus/movimentacoes");
  for (const p of extra) revalidatePath(p);
  return { ok: true, message };
}

async function loadVehicleForInstall(supabase: Supabase, vehicleId: string, position: string) {
  const { data: v } = await supabase
    .from("vehicles")
    .select("id, plate, status, odometer_km, tire_positions")
    .eq("id", vehicleId)
    .maybeSingle();
  if (!v) return { error: { vehicle_id: ["Veículo não encontrado"] } };
  if (!["active", "maintenance"].includes(v.status)) return { error: { vehicle_id: ["Só é possível instalar em veículos ativos ou em manutenção"] } };
  if (!(v.tire_positions ?? []).includes(position))
    return { error: { position: ["Posição inexistente neste veículo"] } };
  const { data: occ } = await supabase
    .from("tires")
    .select("id, serial_number")
    .eq("vehicle_id", vehicleId)
    .eq("position", position)
    .eq("status", "installed")
    .maybeSingle();
  if (occ) return { error: { position: [`Posição ocupada pelo pneu ${occ.serial_number}`] } };
  return { vehicle: { ...v, odometer_km: Number(v.odometer_km) } };
}

const kmMsg = (n: number) => `${Math.round(n).toLocaleString("pt-BR")} km`;

// ---------------- Instalar ----------------
const installSchema = z.object({
  vehicle_id: zUuid("o veículo"),
  position: zRequired("Posição", 20),
  odometer: zNumber("Hodômetro", { min: 0, max: 99_999_999 }),
  notes: zText(500),
});

async function doInstall(session: Session, tireId: string, fd: FormData): Promise<ActionState> {
  const values = valuesOf(fd);
  const parsed = installSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
  const d = parsed.data;
  const supabase = await createClient();
  const tire = await loadTire(supabase, tireId, ["stock"]);
  const res = await loadVehicleForInstall(supabase, d.vehicle_id, d.position);
  if (res.error) return { ok: false, errors: res.error, values };
  const v = res.vehicle;
  if (d.odometer < v.odometer_km)
    return { ok: false, errors: { odometer: [`Informe um valor maior ou igual ao hodômetro atual do veículo (${kmMsg(v.odometer_km)})`] }, values };
  const err = await applyMovement(
    supabase,
    session,
    tire,
    { status: "installed", vehicle_id: v.id, position: d.position, installed_odometer: d.odometer },
    [{ type: "install", to_vehicle_id: v.id, to_position: d.position, vehicle_odometer: d.odometer, notes: d.notes ?? null }],
  );
  if (err) return { ok: false, message: err, values };
  return done(tire.id, `Pneu ${tire.serial_number} instalado em ${v.plate} (${d.position}).`, [`/app/veiculos/${v.id}`]);
}

export async function installTire(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", (session) => doInstall(session, tireId, fd));
}

/** Atalho do mapa de posições: escolhe o pneu do estoque para uma posição vazia. */
export async function installTireAtPosition(vehicleId: string, position: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const tireId = fd.get("tire_id");
    if (typeof tireId !== "string" || !z.uuid().safeParse(tireId).success)
      return { ok: false, errors: { tire_id: ["Selecione o pneu do estoque"] }, values: valuesOf(fd) };
    fd.set("vehicle_id", vehicleId);
    fd.set("position", position);
    return doInstall(session, tireId, fd);
  });
}

// ---------------- Remover ----------------
const removeSchema = z.object({
  odometer: zNumber("Hodômetro", { min: 0, max: 99_999_999 }),
  destination: z.enum(["stock", "retreading", "maintenance", "discarded"], { error: "Selecione o destino" }),
  provider: zText(120),
  reason: zText(500),
  notes: zText(500),
});

export async function removeTire(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = removeSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["installed"]);
    const installedOdo = tire.installed_odometer ?? 0;
    if (d.odometer < installedOdo)
      return { ok: false, errors: { odometer: [`Deve ser maior ou igual ao hodômetro da instalação (${kmMsg(installedOdo)})`] }, values };
    if (d.destination === "retreading" && tire.retread_count >= tire.max_retreads)
      return { ok: false, errors: { destination: [`Limite de recapagens atingido (${tire.retread_count}/${tire.max_retreads}). Descarte ou envie para conserto.`] }, values };
    if (d.destination === "discarded" && !d.reason)
      return { ok: false, errors: { reason: ["Informe o motivo do descarte"] }, values };

    const kmRun = d.odometer - installedOdo;
    const patch: Record<string, unknown> = {
      status: d.destination,
      vehicle_id: null,
      position: null,
      installed_odometer: null,
      km_accumulated: tire.km_accumulated + kmRun,
    };
    if (d.destination === "discarded") {
      patch.discarded_at = new Date().toISOString();
      patch.discard_reason = d.reason;
    }
    const movements: Movement[] = [
      {
        type: "remove",
        from_vehicle_id: tire.vehicle_id,
        from_position: tire.position,
        vehicle_odometer: d.odometer,
        km_run: kmRun,
        notes: d.notes ?? null,
      },
    ];
    const follow = { retreading: "send_retread", maintenance: "send_repair", discarded: "discard" } as const;
    if (d.destination !== "stock")
      movements.push({
        type: follow[d.destination],
        provider: d.destination === "discarded" ? null : (d.provider ?? null),
        notes: d.destination === "discarded" ? d.reason : (d.notes ?? null),
      });
    const err = await applyMovement(supabase, session, tire, patch, movements);
    if (err) return { ok: false, message: err, values };
    return done(tire.id, `Pneu removido (${kmMsg(kmRun)} rodados na posição).`, tire.vehicle_id ? [`/app/veiculos/${tire.vehicle_id}`] : []);
  });
}

// ---------------- Rodízio ----------------
const rotateSchema = z.object({
  vehicle_id: zUuid("o veículo de destino"),
  position: zRequired("Posição de destino", 20),
  odometer: zNumber("Hodômetro do veículo atual", { min: 0, max: 99_999_999 }),
  dest_odometer: zOptNumber("Hodômetro do veículo de destino", { min: 0, max: 99_999_999 }),
  notes: zText(500),
});

export async function rotateTire(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = rotateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["installed"]);
    if (d.vehicle_id === tire.vehicle_id && d.position === tire.position)
      return { ok: false, errors: { position: ["Escolha uma posição diferente da atual"] }, values };
    const installedOdo = tire.installed_odometer ?? 0;
    if (d.odometer < installedOdo)
      return { ok: false, errors: { odometer: [`Deve ser maior ou igual ao hodômetro da instalação (${kmMsg(installedOdo)})`] }, values };
    const res = await loadVehicleForInstall(supabase, d.vehicle_id, d.position);
    if (res.error) return { ok: false, errors: res.error, values };
    const v = res.vehicle;
    const sameVehicle = v.id === tire.vehicle_id;
    const destOdo = sameVehicle ? d.odometer : d.dest_odometer;
    if (destOdo === undefined)
      return { ok: false, errors: { dest_odometer: ["Informe o hodômetro do veículo de destino"] }, values };
    if (!sameVehicle && destOdo < v.odometer_km)
      return { ok: false, errors: { dest_odometer: [`Deve ser maior ou igual ao hodômetro atual do veículo (${kmMsg(v.odometer_km)})`] }, values };

    const kmRun = d.odometer - installedOdo;
    const err = await applyMovement(
      supabase,
      session,
      tire,
      {
        vehicle_id: v.id,
        position: d.position,
        installed_odometer: destOdo,
        km_accumulated: tire.km_accumulated + kmRun,
      },
      [
        {
          type: "rotate",
          from_vehicle_id: tire.vehicle_id,
          from_position: tire.position,
          to_vehicle_id: v.id,
          to_position: d.position,
          vehicle_odometer: destOdo,
          km_run: kmRun,
          notes: [d.notes, sameVehicle ? null : `Hodômetro do veículo de origem: ${kmMsg(d.odometer)}`].filter(Boolean).join(" · ") || null,
        },
      ],
    );
    if (err) return { ok: false, message: err, values };
    return done(tire.id, `Rodízio registrado: ${tire.position} → ${v.plate} ${d.position} (${kmMsg(kmRun)} na posição anterior).`, [
      `/app/veiculos/${v.id}`,
      ...(tire.vehicle_id && !sameVehicle ? [`/app/veiculos/${tire.vehicle_id}`] : []),
    ]);
  });
}

// ---------------- Recapagem / conserto ----------------
const sendSchema = z.object({
  provider: zText(120),
  cost: zNumber("Custo", { min: 0, max: 1_000_000 }).default(0),
  notes: zText(500),
});

export async function sendTireToService(tireId: string, kind: "retreading" | "maintenance", _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = sendSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["stock"]);
    if (kind === "retreading" && tire.retread_count >= tire.max_retreads)
      return {
        ok: false,
        message: `Este pneu já atingiu o limite de recapagens (${tire.retread_count}/${tire.max_retreads}). Envie para conserto ou descarte.`,
        values,
      };
    const err = await applyMovement(supabase, session, tire, { status: kind }, [
      { type: kind === "retreading" ? "send_retread" : "send_repair", provider: d.provider ?? null, cost: d.cost, notes: d.notes ?? null },
    ]);
    if (err) return { ok: false, message: err, values };
    return done(tire.id, kind === "retreading" ? "Pneu enviado para recapagem." : "Pneu enviado para conserto.");
  });
}

const returnRetreadSchema = z.object({
  provider: zText(120),
  cost: zNumber("Custo", { min: 0, max: 1_000_000 }).default(0),
  new_tread_mm: zNumber("Novo sulco", { min: 1.6, max: 40 }),
  notes: zText(500),
});

export async function returnFromRetread(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = returnRetreadSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["retreading"]);
    if (tire.retread_count >= tire.max_retreads)
      return { ok: false, message: `Limite de recapagens atingido (${tire.retread_count}/${tire.max_retreads}). Ajuste o máximo no cadastro ou descarte o pneu.`, values };
    if (d.new_tread_mm <= tire.min_tread_mm)
      return { ok: false, errors: { new_tread_mm: [`Deve ser maior que o sulco mínimo (${tire.min_tread_mm} mm)`] }, values };
    const err = await applyMovement(
      supabase,
      session,
      tire,
      { status: "stock", retread_count: tire.retread_count + 1, current_tread_mm: d.new_tread_mm },
      [{ type: "return_retread", provider: d.provider ?? null, cost: d.cost, notes: [d.notes, `Novo sulco: ${d.new_tread_mm} mm`].filter(Boolean).join(" · ") }],
    );
    if (err) return { ok: false, message: err, values };
    return done(tire.id, `Retorno da recapagem registrado (${tire.retread_count + 1}ª recapagem).`);
  });
}

const returnRepairSchema = z.object({
  provider: zText(120),
  cost: zNumber("Custo", { min: 0, max: 1_000_000 }).default(0),
  notes: zRequired("Descrição do serviço", 500),
});

export async function returnFromRepair(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = returnRepairSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["maintenance"]);
    const err = await applyMovement(supabase, session, tire, { status: "stock" }, [
      { type: "return_repair", provider: d.provider ?? null, cost: d.cost, notes: d.notes },
    ]);
    if (err) return { ok: false, message: err, values };
    return done(tire.id, "Retorno do conserto registrado. Pneu disponível no estoque.");
  });
}

// ---------------- Descarte ----------------
const discardSchema = z.object({ reason: zRequired("Motivo do descarte", 500) });

export async function discardTire(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = discardSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["stock", "maintenance", "retreading"]);
    const err = await applyMovement(
      supabase,
      session,
      tire,
      { status: "discarded", discarded_at: new Date().toISOString(), discard_reason: parsed.data.reason },
      [{ type: "discard", notes: parsed.data.reason }],
    );
    if (err) return { ok: false, message: err, values };
    return done(tire.id, "Pneu descartado.");
  });
}

// ---------------- Inspeção ----------------
const inspectionSchema = z
  .object({
    tread_outer_mm: zOptNumber("Sulco externo", { min: 0, max: 40 }),
    tread_center_mm: zOptNumber("Sulco central", { min: 0, max: 40 }),
    tread_inner_mm: zOptNumber("Sulco interno", { min: 0, max: 40 }),
    pressure_psi: zOptNumber("Pressão medida", { min: 0, max: 250 }),
    is_calibration: zBool.default(false),
    pressure_after_psi: zOptNumber("Pressão após calibrar", { min: 0, max: 250 }),
    vehicle_odometer: zOptNumber("Hodômetro", { min: 0, max: 99_999_999 }),
    irregular_wear: zBool.default(false),
    notes: zText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.tread_outer_mm === undefined && d.tread_center_mm === undefined && d.tread_inner_mm === undefined)
      ctx.addIssue({ code: "custom", path: ["tread_center_mm"], message: "Informe ao menos uma medição de sulco" });
    if (d.is_calibration && d.pressure_after_psi === undefined)
      ctx.addIssue({ code: "custom", path: ["pressure_after_psi"], message: "Informe a pressão após a calibragem" });
  });

export async function addInspection(tireId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("tires", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = inspectionSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const tire = await loadTire(supabase, tireId, ["installed", "stock"]);
    const treads = [d.tread_outer_mm, d.tread_center_mm, d.tread_inner_mm].filter((n): n is number => n !== undefined);
    const tread = Math.min(...treads);
    const autoIrregular = treads.length >= 2 && Math.max(...treads) - tread >= 2;
    if (tire.status === "installed" && d.vehicle_odometer !== undefined && tire.installed_odometer !== null && d.vehicle_odometer < tire.installed_odometer)
      return { ok: false, errors: { vehicle_odometer: [`Deve ser maior ou igual ao hodômetro da instalação (${kmMsg(tire.installed_odometer)})`] }, values };
    const { error } = await supabase.from("tire_inspections").insert({
      company_id: session.company.id,
      tire_id: tire.id,
      vehicle_id: tire.status === "installed" ? tire.vehicle_id : null,
      position: tire.status === "installed" ? tire.position : null,
      tread_outer_mm: d.tread_outer_mm ?? null,
      tread_center_mm: d.tread_center_mm ?? null,
      tread_inner_mm: d.tread_inner_mm ?? null,
      tread_mm: tread,
      pressure_psi: d.pressure_psi ?? null,
      is_calibration: d.is_calibration,
      pressure_after_psi: d.is_calibration ? (d.pressure_after_psi ?? null) : null,
      vehicle_odometer: d.vehicle_odometer ?? null,
      irregular_wear: d.irregular_wear || autoIrregular,
      notes: d.notes ?? null,
    });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await supabase.rpc("refresh_alerts", { p_company: null });
    const alerts: string[] = [];
    if (tread <= tire.min_tread_mm + 1) alerts.push("sulco próximo do limite");
    if (d.irregular_wear || autoIrregular) alerts.push("desgaste irregular");
    return done(tire.id, `Inspeção registrada (sulco ${tread.toLocaleString("pt-BR")} mm)${alerts.length ? ` — alerta: ${alerts.join(" e ")}` : ""}.`);
  });
}
