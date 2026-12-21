"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors, zRequired, zText } from "@/lib/actions";
import type { ActionState } from "@/lib/types";
import { isValidCnpj, UF_OPTIONS } from "./_shared";

const UFS = UF_OPTIONS.map((u) => u.value) as [string, ...string[]];
const zEmail = (label: string) => z.email({ error: `${label} inválido` }).max(160).optional();

const companySchema = z.object({
  name: zRequired("Razão social", 160).refine((v) => v.length >= 2, "Informe a razão social"),
  trade_name: zText(120),
  cnpj: z
    .string()
    .optional()
    .transform((v) => (v ? v.replace(/\D/g, "") : undefined))
    .refine((v) => !v || isValidCnpj(v), "CNPJ inválido"),
  phone: z.string().optional().refine((v) => !v || /^[0-9()+\-\s]{8,20}$/.test(v), "Telefone inválido"),
  email: zEmail("E-mail"),
  city: zText(80),
  state: z.enum(UFS, { error: "UF inválida" }).optional(),
  dpo_email: zEmail("E-mail do encarregado"),
  dpo_name: zText(120),
});

export async function updateCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("settings", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = companySchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const { data: current } = await supabase.from("companies").select("settings").eq("id", session.company.id).single();
    const settings = { ...((current?.settings as Record<string, unknown>) ?? {}), dpo_email: d.dpo_email ?? null, dpo_name: d.dpo_name ?? null };
    const { error } = await supabase
      .from("companies")
      .update({
        name: d.name,
        trade_name: d.trade_name ?? null,
        cnpj: d.cnpj ?? null,
        phone: d.phone ?? null,
        email: d.email ?? null,
        city: d.city ?? null,
        state: d.state ?? null,
        settings,
      })
      .eq("id", session.company.id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidatePath("/app", "layout");
    return { ok: true, message: "Dados da empresa atualizados." };
  });
}

// ---------------- Unidades / filiais ----------------
const branchSchema = z.object({
  name: zRequired("Nome", 120).refine((v) => v.length >= 2, "Mínimo de 2 caracteres"),
  city: zText(80),
  state: z.enum(UFS, { error: "UF inválida" }).optional(),
});

export async function saveBranch(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("settings", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = branchSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const row = { name: parsed.data.name, city: parsed.data.city ?? null, state: parsed.data.state ?? null };
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("branches").update(row).eq("id", id)
      : await supabase.from("branches").insert({ ...row, company_id: session.company.id });
    if (error) {
      if (error.code === "23505") return { ok: false, errors: { name: ["Já existe uma unidade com este nome"] }, values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    revalidatePath("/app/configuracoes");
    return { ok: true, message: id ? "Unidade atualizada." : "Unidade cadastrada." };
  });
}

export async function setBranchActive(id: string, active: boolean): Promise<ActionState> {
  return withPermission("settings", "edit", async () => {
    const supabase = await createClient();
    if (!active) {
      const { count } = await supabase.from("branches").select("id", { count: "exact", head: true }).eq("active", true).neq("id", id);
      if (!count) return { ok: false, message: "Mantenha ao menos uma unidade ativa." };
    }
    const { error } = await supabase.from("branches").update({ active }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/configuracoes");
    return { ok: true, message: active ? "Unidade reativada." : "Unidade desativada." };
  });
}

export async function deleteBranch(id: string): Promise<ActionState> {
  return withPermission("settings", "edit", async () => {
    const supabase = await createClient();
    const { count: total } = await supabase.from("branches").select("id", { count: "exact", head: true });
    if ((total ?? 0) <= 1) return { ok: false, message: "A empresa precisa de ao menos uma unidade." };
    // Exclusão apagaria o vínculo (SET NULL) de veículos, pneus, motoristas e usuários: bloqueia se houver uso.
    const checks = await Promise.all(
      (["vehicles", "tires", "drivers", "profiles"] as const).map((t) =>
        supabase.from(t).select("id", { count: "exact", head: true }).eq("branch_id", id),
      ),
    );
    const used = checks.reduce((s, c) => s + (c.count ?? 0), 0);
    if (used > 0)
      return { ok: false, message: `Esta unidade possui ${used} registro(s) vinculado(s) (veículos, pneus, motoristas ou usuários). Desative-a em vez de excluir.` };
    const { error } = await supabase.from("branches").delete().eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/configuracoes");
    return { ok: true, message: "Unidade excluída." };
  });
}
