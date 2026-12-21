"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, formToObject, valuesOf, withPermission, zBool, zNumber, zOptNumber, zOptUuid, zText, zUuid, zodErrors } from "@/lib/actions";
import { fmtDate, fromLocalInput, todayISO } from "@/lib/format";
import { fuelFlagLabels } from "@/lib/labels";
import type { ActionState } from "@/lib/types";
import type { Session } from "@/lib/auth";

const FUEL = ["diesel_s10", "diesel_s500", "gasoline", "ethanol", "flex", "gnv", "arla32", "electric", "other"] as const;

const fuelSchema = z.object({
  vehicle_id: zUuid("o veículo"),
  driver_id: zOptUuid("Motorista"),
  fueled_at: z
    .string({ error: "Data e hora são obrigatórias" })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data e hora inválidas"),
  odometer_km: zNumber("Hodômetro", { min: 0, max: 99_999_999 }),
  liters: zNumber("Volume (litros)", { min: 0.001, max: 5000 }),
  price_per_liter: zNumber("Preço por litro", { min: 0.001, max: 100 }),
  total_amount: zOptNumber("Valor total", { min: 0.01, max: 1_000_000 }),
  fuel_type: z.enum(FUEL, { error: "Selecione o combustível" }),
  station: zText(120),
  city: zText(120),
  full_tank: zBool,
  invoice_number: zText(60),
  notes: zText(2000),
});

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Recalcula o abastecimento seguinte do veículo (o consumo dele depende do anterior). */
async function recomputeNext(supabase: Supa, vehicleId: string, after: string) {
  const { data: next } = await supabase
    .from("fuel_entries")
    .select("id, odometer_km")
    .eq("vehicle_id", vehicleId)
    .gt("fueled_at", after)
    .order("fueled_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (next) await supabase.from("fuel_entries").update({ odometer_km: next.odometer_km }).eq("id", next.id);
}

async function parseAndCheck(session: Session, fd: FormData) {
  const values = valuesOf(fd);
  const parsed = fuelSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: { ok: false, errors: zodErrors(parsed.error), values } as ActionState };
  const d = parsed.data;
  const supabase = await createClient();
  const fueledAt = fromLocalInput(d.fueled_at);
  if (Date.parse(fueledAt) > Date.now() + 10 * 60_000)
    return { error: { ok: false, errors: { fueled_at: ["A data do abastecimento não pode estar no futuro"] }, values } as ActionState };

  let driverId = d.driver_id ?? null;
  if (session.profile.role === "driver") {
    const { data: own } = await supabase.from("drivers").select("id").eq("profile_id", session.userId).maybeSingle();
    if (!own) return { error: { ok: false, message: "Seu usuário não está vinculado a um cadastro de motorista. Procure o gestor da frota.", values } as ActionState };
    driverId = own.id;
  } else if (driverId) {
    const { data: drv } = await supabase.from("drivers").select("id").eq("id", driverId).maybeSingle();
    if (!drv) return { error: { ok: false, errors: { driver_id: ["Motorista não encontrado"] }, values } as ActionState };
  }
  const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", d.vehicle_id).maybeSingle();
  if (!vehicle) return { error: { ok: false, errors: { vehicle_id: ["Veículo não encontrado"] }, values } as ActionState };

  const total = d.total_amount ?? Math.round(d.liters * d.price_per_liter * 100) / 100;
  const row = {
    vehicle_id: d.vehicle_id,
    driver_id: driverId,
    fueled_at: fueledAt,
    odometer_km: d.odometer_km,
    liters: d.liters,
    price_per_liter: d.price_per_liter,
    total_amount: total,
    fuel_type: d.fuel_type,
    station: d.station ?? null,
    city: d.city ?? null,
    full_tank: d.full_tank,
    invoice_number: d.invoice_number ?? null,
    notes: d.notes ?? null,
  };
  return { row, values, supabase };
}

const flagsText = (flags: string[]) => flags.map((f) => fuelFlagLabels[f] ?? f).join(" · ");

export async function createFuelEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fuel", "create", async (session) => {
    const r = await parseAndCheck(session, fd);
    if ("error" in r) return r.error!;
    const { row, values, supabase } = r;
    const { data, error } = await supabase
      .from("fuel_entries")
      .insert({ ...row, company_id: session.company.id, client_id: crypto.randomUUID() })
      .select("id, flags")
      .single();
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await recomputeNext(supabase, row.vehicle_id, row.fueled_at);
    revalidatePath("/app/abastecimento");
    revalidatePath(`/app/veiculos/${row.vehicle_id}`);
    const flags = (data.flags ?? []) as string[];
    return {
      ok: true,
      message: "Abastecimento registrado.",
      redirectTo: `/app/abastecimento/${data.id}`,
      values: flags.length ? { flags: flagsText(flags) } : undefined,
    };
  });
}

export async function updateFuelEntry(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fuel", "edit", async (session) => {
    const r = await parseAndCheck(session, fd);
    if ("error" in r) return r.error!;
    const { row, values, supabase } = r;
    const { data: before } = await supabase.from("fuel_entries").select("vehicle_id, fueled_at, flags, reviewed").eq("id", id).maybeSingle();
    if (!before) return { ok: false, message: "Abastecimento não encontrado ou sem permissão.", values };
    const { data, error } = await supabase.from("fuel_entries").update(row).eq("id", id).select("id, flags").single();
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    const flags = (data.flags ?? []) as string[];
    // Novas divergências após a edição exigem nova revisão
    const changed = flags.some((f) => !(before.flags ?? []).includes(f));
    if (before.reviewed && changed) await supabase.from("fuel_entries").update({ reviewed: false }).eq("id", id);
    await recomputeNext(supabase, before.vehicle_id, before.fueled_at);
    if (before.vehicle_id !== row.vehicle_id || before.fueled_at !== row.fueled_at) await recomputeNext(supabase, row.vehicle_id, row.fueled_at);
    revalidatePath("/app/abastecimento");
    revalidatePath(`/app/abastecimento/${id}`);
    return {
      ok: true,
      message: "Abastecimento atualizado.",
      redirectTo: `/app/abastecimento/${id}`,
      values: flags.length ? { flags: flagsText(flags) } : undefined,
    };
  });
}

export async function deleteFuelEntry(id: string): Promise<ActionState> {
  return withPermission("fuel", "delete", async () => {
    const supabase = await createClient();
    const { data: before } = await supabase.from("fuel_entries").select("vehicle_id, fueled_at").eq("id", id).maybeSingle();
    if (!before) return { ok: false, message: "Abastecimento não encontrado ou sem permissão." };
    const { data, error } = await supabase.from("fuel_entries").delete().eq("id", id).select("id");
    if (error) return { ok: false, message: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, message: "Você não tem permissão para excluir este lançamento." };
    await recomputeNext(supabase, before.vehicle_id, before.fueled_at);
    revalidatePath("/app/abastecimento");
    return { ok: true, message: "Abastecimento excluído.", redirectTo: "/app/abastecimento" };
  });
}

const reviewSchema = z.object({ review_note: zText(1000) });

export async function reviewFuelEntry(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fuel", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = reviewSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data: cur } = await supabase.from("fuel_entries").select("notes, reviewed").eq("id", id).maybeSingle();
    if (!cur) return { ok: false, message: "Abastecimento não encontrado ou sem permissão." };
    if (cur.reviewed) return { ok: true, message: "Este abastecimento já foi revisado." };
    const line = `[Revisado em ${fmtDate(todayISO())} por ${session.profile.full_name}]${parsed.data.review_note ? ` ${parsed.data.review_note}` : ""}`;
    const notes = cur.notes ? `${cur.notes}\n${line}` : line;
    const { error } = await supabase.from("fuel_entries").update({ reviewed: true, notes }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidatePath("/app/abastecimento");
    revalidatePath(`/app/abastecimento/${id}`);
    return { ok: true, message: "Abastecimento marcado como revisado. O alerta foi resolvido." };
  });
}
