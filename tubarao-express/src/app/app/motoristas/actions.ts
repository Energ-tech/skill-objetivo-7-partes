"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, formToObject, valuesOf, withPermission, zBool, zOptDate, zOptUuid, zRequired, zText, zodErrors } from "@/lib/actions";
import type { ActionState } from "@/lib/types";
import { CNH_CATEGORIES, isValidCpf, onlyDigits } from "./utils";

const driverSchema = z.object({
  name: zRequired("Nome", 160).refine((v) => v.length >= 2, "Informe o nome completo"),
  cpf: z
    .string({ error: "CPF é obrigatório" })
    .transform(onlyDigits)
    .refine((v) => v.length === 11, "CPF deve ter 11 dígitos")
    .refine(isValidCpf, "CPF inválido (dígitos verificadores não conferem)"),
  cnh_number: z
    .string()
    .optional()
    .transform((v) => (v ? onlyDigits(v) : undefined))
    .refine((v) => !v || /^[0-9]{9,11}$/.test(v), "Nº da CNH deve ter de 9 a 11 dígitos"),
  cnh_category: z.enum(CNH_CATEGORIES, { error: "Categoria inválida" }).optional(),
  cnh_expiry: zOptDate("Validade da CNH"),
  phone: z
    .string()
    .optional()
    .transform((v) => (v ? onlyDigits(v) : undefined))
    .refine((v) => !v || /^[0-9]{10,11}$/.test(v), "Telefone deve ter DDD + número (10 ou 11 dígitos)"),
  email: z.email({ error: "E-mail inválido" }).max(160).optional(),
  branch_id: zOptUuid("Unidade"),
  profile_id: zOptUuid("Usuário"),
  active: zBool,
  notes: zText(2000),
});

type DriverInput = z.infer<typeof driverSchema>;

function toRow(d: DriverInput) {
  return {
    name: d.name,
    cpf: d.cpf,
    cnh_number: d.cnh_number ?? null,
    cnh_category: d.cnh_category ?? null,
    cnh_expiry: d.cnh_expiry ?? null,
    phone: d.phone ?? null,
    email: d.email?.toLowerCase() ?? null,
    branch_id: d.branch_id ?? null,
    profile_id: d.profile_id ?? null,
    active: d.active,
    notes: d.notes ?? null,
  };
}

/** Confere se o usuário escolhido é da empresa, tem papel motorista e está livre. */
async function checkProfile(supabase: Awaited<ReturnType<typeof createClient>>, companyId: string, profileId: string | undefined, driverId: string | null) {
  if (!profileId) return null;
  const { data: p } = await supabase.from("profiles").select("id, role, company_id, active").eq("id", profileId).maybeSingle();
  if (!p || p.company_id !== companyId) return "Usuário não encontrado";
  if (p.role !== "driver") return "O usuário vinculado precisa ter o perfil Motorista";
  let q = supabase.from("drivers").select("id, name").eq("profile_id", profileId);
  if (driverId) q = q.neq("id", driverId);
  const { data: other } = await q.maybeSingle();
  if (other) return `Este usuário já está vinculado a ${other.name}`;
  return null;
}

function mapDbError(error: { code?: string; message?: string; details?: string }, values: Record<string, string>): ActionState {
  if (error.code === "23505") {
    const txt = `${error.message ?? ""} ${error.details ?? ""}`;
    if (/profile/i.test(txt)) return { ok: false, errors: { profile_id: ["Este usuário já está vinculado a outro motorista"] }, values };
    return { ok: false, errors: { cpf: ["Já existe um motorista com este CPF"] }, values };
  }
  return { ok: false, message: dbErrorMessage(error), values };
}

export async function createDriver(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("drivers", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = driverSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const pErr = await checkProfile(supabase, session.company.id, parsed.data.profile_id, null);
    if (pErr) return { ok: false, errors: { profile_id: [pErr] }, values };
    const { data, error } = await supabase
      .from("drivers")
      .insert({ ...toRow(parsed.data), company_id: session.company.id })
      .select("id")
      .single();
    if (error) return mapDbError(error, values);
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath("/app/motoristas");
    return { ok: true, message: "Motorista cadastrado.", redirectTo: `/app/motoristas/${data.id}` };
  });
}

export async function updateDriver(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("drivers", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = driverSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const pErr = await checkProfile(supabase, session.company.id, parsed.data.profile_id, id);
    if (pErr) return { ok: false, errors: { profile_id: [pErr] }, values };
    const { data, error } = await supabase.from("drivers").update(toRow(parsed.data)).eq("id", id).select("id");
    if (error) return mapDbError(error, values);
    if (!data?.length) return { ok: false, message: "Motorista não encontrado ou sem permissão.", values };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath("/app/motoristas");
    revalidatePath(`/app/motoristas/${id}`);
    return { ok: true, message: "Motorista atualizado.", redirectTo: `/app/motoristas/${id}` };
  });
}

export async function setDriverActive(id: string, active: boolean): Promise<ActionState> {
  return withPermission("drivers", "edit", async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.from("drivers").update({ active }).eq("id", id).select("id");
    if (error) return { ok: false, message: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, message: "Motorista não encontrado ou sem permissão." };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath("/app/motoristas");
    revalidatePath(`/app/motoristas/${id}`);
    return { ok: true, message: active ? "Motorista reativado." : "Motorista inativado." };
  });
}

export async function deleteDriver(id: string): Promise<ActionState> {
  return withPermission("drivers", "delete", async () => {
    const supabase = await createClient();
    const [fuel, fines, checklists] = await Promise.all([
      supabase.from("fuel_entries").select("id", { count: "exact", head: true }).eq("driver_id", id),
      supabase.from("fines").select("id", { count: "exact", head: true }).eq("driver_id", id),
      supabase.from("checklists").select("id", { count: "exact", head: true }).eq("driver_id", id),
    ]);
    const links = (fuel.count ?? 0) + (fines.count ?? 0) + (checklists.count ?? 0);
    if (links > 0)
      return {
        ok: false,
        message: `Este motorista possui ${links} registro(s) vinculado(s) (abastecimentos, multas ou checklists). Inative o cadastro para preservar o histórico.`,
      };
    const { data, error } = await supabase.from("drivers").delete().eq("id", id).select("id");
    if (error) return { ok: false, message: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, message: "Motorista não encontrado ou sem permissão." };
    await supabase.rpc("refresh_alerts", { p_company: null });
    revalidatePath("/app/motoristas");
    return { ok: true, message: "Motorista excluído.", redirectTo: "/app/motoristas" };
  });
}
