"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors,
  zDate, zNumber, zOptDate, zOptNumber, zOptUuid, zRequired, zText, zUuid,
} from "@/lib/actions";
import { normalizePlate } from "@/lib/format";
import type { ActionState } from "@/lib/types";

const VEHICLE_TYPES = ["truck", "tractor", "trailer", "semi_trailer", "implement", "utility", "car", "bus", "motorcycle", "other"] as const;
const STATUSES = ["active", "maintenance", "inactive", "sold"] as const;
const FUEL = ["diesel_s10", "diesel_s500", "gasoline", "ethanol", "flex", "gnv", "arla32", "electric", "other"] as const;

const vehicleSchema = z.object({
  plate: z
    .string({ error: "Placa é obrigatória" })
    .transform(normalizePlate)
    .refine((p) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p), "Placa inválida (ex.: ABC1D23 ou ABC1234)"),
  type: z.enum(VEHICLE_TYPES, { error: "Selecione o tipo" }),
  brand: zRequired("Marca", 60),
  model: zRequired("Modelo", 80),
  year_manufacture: zOptNumber("Ano de fabricação", { min: 1950, max: 2100 }),
  year_model: zOptNumber("Ano do modelo", { min: 1950, max: 2101 }),
  color: zText(40),
  renavam: z
    .string()
    .optional()
    .transform((v) => (v ? v.replace(/\D/g, "") : undefined))
    .refine((v) => !v || /^[0-9]{9,11}$/.test(v), "RENAVAM deve ter de 9 a 11 dígitos"),
  chassis: z
    .string()
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, "") : undefined))
    .refine((v) => !v || /^[A-HJ-NPR-Z0-9]{17}$/.test(v), "Chassi deve ter 17 caracteres (sem I, O e Q)"),
  fleet_number: zText(30),
  odometer_km: zNumber("Quilometragem", { min: 0, max: 99_999_999 }).default(0),
  status: z.enum(STATUSES).default("active"),
  branch_id: zOptUuid("Unidade"),
  fuel_type: z.enum(FUEL).optional(),
  tank_capacity_l: zOptNumber("Capacidade do tanque", { min: 1, max: 5000 }),
  expected_km_per_l: zOptNumber("Consumo esperado", { min: 0.5, max: 50 }),
  axle_count: zOptNumber("Número de eixos", { min: 1, max: 12 }),
  tire_positions: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? Array.from(new Set(v.split(/[,;\n]/).map((s) => s.trim().toUpperCase()).filter(Boolean))).slice(0, 40)
        : [],
    ),
  acquisition_date: zOptDate("Data de aquisição"),
  acquisition_value: zOptNumber("Valor de aquisição", { min: 0 }),
  notes: zText(2000),
});

function toRow(d: z.infer<typeof vehicleSchema>) {
  return {
    ...d,
    color: d.color ?? null,
    renavam: d.renavam ?? null,
    chassis: d.chassis ?? null,
    fleet_number: d.fleet_number ?? null,
    branch_id: d.branch_id ?? null,
    fuel_type: d.fuel_type ?? null,
    tank_capacity_l: d.tank_capacity_l ?? null,
    expected_km_per_l: d.expected_km_per_l ?? null,
    axle_count: d.axle_count ?? null,
    year_manufacture: d.year_manufacture ?? null,
    year_model: d.year_model ?? null,
    acquisition_date: d.acquisition_date ?? null,
    acquisition_value: d.acquisition_value ?? null,
    notes: d.notes ?? null,
  };
}

export async function createVehicle(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("vehicles", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = vehicleSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("vehicles")
      .insert({ ...toRow(parsed.data), company_id: session.company.id })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return { ok: false, errors: { plate: ["Já existe um veículo com esta placa"] }, values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    revalidatePath("/app/veiculos");
    return { ok: true, message: "Veículo cadastrado.", redirectTo: `/app/veiculos/${data.id}` };
  });
}

export async function updateVehicle(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("vehicles", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = vehicleSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { error } = await supabase.from("vehicles").update(toRow(parsed.data)).eq("id", id);
    if (error) {
      if (error.code === "23505") return { ok: false, errors: { plate: ["Já existe um veículo com esta placa"] }, values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    revalidatePath(`/app/veiculos/${id}`);
    return { ok: true, message: "Veículo atualizado.", redirectTo: `/app/veiculos/${id}` };
  });
}

export async function deleteVehicle(id: string): Promise<ActionState> {
  return withPermission("vehicles", "delete", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("vehicles").delete().eq("id", id);
    if (error) {
      if (error.code === "23503")
        return { ok: false, message: "Este veículo possui ordens de serviço, checklists ou abastecimentos. Altere o status para Inativo ou Vendido." };
      return { ok: false, message: dbErrorMessage(error) };
    }
    revalidatePath("/app/veiculos");
    return { ok: true, message: "Veículo excluído.", redirectTo: "/app/veiculos" };
  });
}

export async function setVehiclePhoto(id: string, path: string | null): Promise<ActionState> {
  return withPermission("vehicles", "edit", async (session) => {
    if (path && !path.startsWith(`${session.company.id}/`)) return { ok: false, message: "Caminho inválido." };
    const supabase = await createClient();
    const { data: current } = await supabase.from("vehicles").select("photo_path").eq("id", id).single();
    const { error } = await supabase.from("vehicles").update({ photo_path: path }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    if (current?.photo_path && current.photo_path !== path) await supabase.storage.from("photos").remove([current.photo_path]);
    revalidatePath(`/app/veiculos/${id}`);
    return { ok: true, message: path ? "Foto atualizada." : "Foto removida." };
  });
}

// ---------------- Hodômetro ----------------
const odometerSchema = z.object({
  km: zNumber("Quilometragem", { min: 0, max: 99_999_999 }),
  read_at: zDate("Data"),
});

export async function addOdometerReading(vehicleId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("vehicles", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = odometerSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data: v } = await supabase.from("vehicles").select("odometer_km").eq("id", vehicleId).single();
    if (!v) return { ok: false, message: "Veículo não encontrado." };
    if (parsed.data.km < Number(v.odometer_km))
      return { ok: false, errors: { km: [`Informe um valor maior ou igual ao atual (${Number(v.odometer_km).toLocaleString("pt-BR")} km)`] }, values };
    const { error } = await supabase.from("odometer_readings").insert({
      company_id: session.company.id,
      vehicle_id: vehicleId,
      km: parsed.data.km,
      read_at: `${parsed.data.read_at}T12:00:00-03:00`,
      source: "manual",
    });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    const { error: e2 } = await supabase.from("vehicles").update({ odometer_km: parsed.data.km }).eq("id", vehicleId);
    if (e2) return { ok: false, message: dbErrorMessage(e2) };
    revalidatePath(`/app/veiculos/${vehicleId}`);
    return { ok: true, message: "Quilometragem registrada." };
  });
}

// ---------------- Documentos ----------------
const docSchema = z.object({
  doc_type: zRequired("Tipo de documento", 60),
  number: zText(60),
  issue_date: zOptDate("Data de emissão"),
  expiry_date: zOptDate("Data de validade"),
  notes: zText(500),
});

export async function saveVehicleDocument(vehicleId: string, docId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("vehicles", docId ? "edit" : "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = docSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    if (d.issue_date && d.expiry_date && d.expiry_date < d.issue_date)
      return { ok: false, errors: { expiry_date: ["A validade deve ser posterior à emissão"] }, values };
    const row = {
      doc_type: d.doc_type,
      number: d.number ?? null,
      issue_date: d.issue_date ?? null,
      expiry_date: d.expiry_date ?? null,
      notes: d.notes ?? null,
    };
    const supabase = await createClient();
    const { error } = docId
      ? await supabase.from("vehicle_documents").update(row).eq("id", docId)
      : await supabase.from("vehicle_documents").insert({ ...row, vehicle_id: vehicleId, company_id: session.company.id });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath(`/app/veiculos/${vehicleId}`);
    return { ok: true, message: docId ? "Documento atualizado." : "Documento cadastrado." };
  });
}

export async function deleteVehicleDocument(vehicleId: string, docId: string): Promise<ActionState> {
  return withPermission("vehicles", "delete", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("vehicle_documents").delete().eq("id", docId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath(`/app/veiculos/${vehicleId}`);
    return { ok: true, message: "Documento excluído." };
  });
}

// ---------------- Composições (cavalo x carreta x implementos) ----------------
const couplingSchema = z.object({
  tractor_id: zUuid("o cavalo mecânico / caminhão"),
  trailer_id: zUuid("a carreta / implemento"),
  position: zNumber("Posição", { min: 1, max: 5 }).default(1),
  notes: zText(500),
});

export async function coupleVehicles(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("vehicles", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = couplingSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    if (d.tractor_id === d.trailer_id) return { ok: false, errors: { trailer_id: ["Selecione veículos diferentes"] }, values };
    const supabase = await createClient();
    const { data: vs } = await supabase.from("vehicles").select("id, type, plate").in("id", [d.tractor_id, d.trailer_id]);
    const tractor = vs?.find((v) => v.id === d.tractor_id);
    const trailer = vs?.find((v) => v.id === d.trailer_id);
    if (!tractor || !trailer) return { ok: false, message: "Veículo não encontrado.", values };
    if (!["tractor", "truck"].includes(tractor.type))
      return { ok: false, errors: { tractor_id: ["O veículo trator deve ser cavalo mecânico ou caminhão"] }, values };
    if (!["trailer", "semi_trailer", "implement"].includes(trailer.type))
      return { ok: false, errors: { trailer_id: ["O engate deve ser carreta, semirreboque ou implemento"] }, values };
    const { error } = await supabase.from("vehicle_couplings").insert({
      company_id: session.company.id,
      tractor_id: d.tractor_id,
      trailer_id: d.trailer_id,
      position: d.position,
      notes: d.notes ?? null,
    });
    if (error) {
      if (error.code === "23505") return { ok: false, errors: { trailer_id: [`${trailer.plate} já está engatada em outro veículo. Desengate primeiro.`] }, values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    revalidatePath("/app/veiculos/composicoes");
    revalidatePath(`/app/veiculos/${d.tractor_id}`);
    return { ok: true, message: `${trailer.plate} engatada em ${tractor.plate}.` };
  });
}

export async function uncoupleVehicles(couplingId: string): Promise<ActionState> {
  return withPermission("vehicles", "edit", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("vehicle_couplings").update({ uncoupled_at: new Date().toISOString() }).eq("id", couplingId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/veiculos/composicoes");
    return { ok: true, message: "Desengate registrado." };
  });
}
