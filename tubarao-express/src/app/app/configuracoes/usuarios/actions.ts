"use server";

import { revalidatePath } from "next/cache";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors, zOptUuid, zRequired, ActionError } from "@/lib/actions";
import type { Session } from "@/lib/auth";
import { env } from "@/lib/env";
import type { ActionState, AppRole } from "@/lib/types";

export type UserActionState = ActionState & { password?: string; email?: string };

const ROLE_KEYS = ["admin", "fleet_manager", "finance", "mechanic", "driver", "operator"] as const;
const BAN_FOREVER = "876000h";

function generatePassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  let p = "";
  for (let i = 0; i < 8; i++) p += alphabet[randomInt(alphabet.length)];
  for (let i = 0; i < 3; i++) p += digits[randomInt(digits.length)];
  return `${p.slice(0, 4)}-${p.slice(4)}`;
}

const passwordRule = z
  .string()
  .min(8, "A senha deve ter pelo menos 8 caracteres")
  .max(72, "Máximo de 72 caracteres")
  .regex(/[A-Za-z]/, "Use ao menos uma letra")
  .regex(/[0-9]/, "Use ao menos um número");

const createSchema = z
  .object({
    full_name: zRequired("Nome", 160).refine((v) => v.length >= 2, "Informe o nome completo"),
    email: z.email({ error: "E-mail inválido" }).max(160).transform((v) => v.toLowerCase()),
    phone: z.string().optional().refine((v) => !v || /^[0-9()+\-\s]{8,20}$/.test(v), "Telefone inválido"),
    role: z.enum(ROLE_KEYS, { error: "Selecione o perfil" }),
    branch_id: zOptUuid("Unidade"),
    mode: z.enum(["password", "invite"]).default("password"),
    password: passwordRule.optional(),
  });

async function assertBranch(branchId: string | undefined) {
  if (!branchId) return;
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("id").eq("id", branchId).maybeSingle();
  if (!data) throw new ActionError("Unidade inválida.");
}

async function log(description: string, recordId: string) {
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "CUSTOM", p_table: "profiles", p_record: recordId, p_description: description });
}

export async function createUser(_: ActionState, fd: FormData): Promise<UserActionState> {
  return withPermission("users", "create", async (session) => {
    const values = valuesOf(fd);
    delete values.password;
    const parsed = createSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    if (d.role === "admin" && session.profile.role !== "admin")
      return { ok: false, errors: { role: ["Somente administradores podem criar outros administradores"] }, values };
    await assertBranch(d.branch_id);

    const admin = createAdminClient();
    const meta = { full_name: d.full_name, company_id: session.company.id, invited_by: session.userId };
    let userId: string;
    let password: string | undefined;

    if (d.mode === "invite") {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(d.email, {
        data: meta,
        redirectTo: `${env.siteUrl()}/auth/callback?next=/redefinir-senha`,
      });
      if (error || !data.user) return emailError(error, d.email, session, values, true);
      userId = data.user.id;
    } else {
      password = d.password ?? generatePassword();
      const { data, error } = await admin.auth.admin.createUser({ email: d.email, password, email_confirm: true, user_metadata: meta });
      if (error || !data.user) return emailError(error, d.email, session, values, false);
      userId = data.user.id;
    }

    const { error: pErr } = await admin.from("profiles").insert({
      id: userId,
      company_id: session.company.id,
      full_name: d.full_name,
      email: d.email,
      phone: d.phone ?? null,
      role: d.role as AppRole,
      branch_id: d.branch_id ?? null,
    });
    if (pErr) {
      await admin.auth.admin.deleteUser(userId);
      console.error(pErr);
      return { ok: false, message: dbErrorMessage(pErr), values };
    }
    await log(`Criou o usuário ${d.full_name} (${d.email})${d.mode === "invite" ? " por convite" : ""}`, userId);
    revalidatePath("/app/configuracoes/usuarios");
    const result: UserActionState = {
      ok: true,
      message: d.mode === "invite" ? `Convite enviado para ${d.email}.` : "Usuário criado.",
      password,
      email: d.email,
    };
    return result;
  });
}

async function emailError(
  error: { message?: string; code?: string; status?: number } | null,
  email: string,
  session: Session,
  values: Record<string, string>,
  invite: boolean,
): Promise<UserActionState> {
  const msg = `${error?.code ?? ""} ${error?.message ?? ""}`;
  if (/email_exists|already (been )?registered|already exists/i.test(msg)) {
    const admin = createAdminClient();
    const { data: existing } = await admin.from("profiles").select("company_id").ilike("email", email).maybeSingle();
    if (existing?.company_id === session.company.id)
      return { ok: false, errors: { email: ["Este e-mail já é usuário da sua empresa"] }, values };
    return { ok: false, errors: { email: ["Este e-mail já está cadastrado no Tubarão Express em outra empresa. Use outro e-mail."] }, values };
  }
  if (error?.code === "weak_password") return { ok: false, errors: { password: ["Senha fraca. Use letras, números e símbolos."] }, values };
  console.error("createUser", error);
  if (invite)
    return { ok: false, message: "Não foi possível enviar o convite por e-mail (verifique a configuração de SMTP do Supabase). Crie o usuário com senha provisória.", values };
  return { ok: false, message: "Não foi possível criar o usuário. Tente novamente.", values };
}

// ---------------- Edição ----------------
const updateSchema = z.object({
  full_name: zRequired("Nome", 160).refine((v) => v.length >= 2, "Informe o nome completo"),
  phone: z.string().optional().refine((v) => !v || /^[0-9()+\-\s]{8,20}$/.test(v), "Telefone inválido"),
  role: z.enum(ROLE_KEYS, { error: "Selecione o perfil" }),
  branch_id: zOptUuid("Unidade"),
});

async function loadTarget(id: string) {
  if (!z.uuid().safeParse(id).success) throw new ActionError("Usuário inválido.");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, role, active, company_id").eq("id", id).maybeSingle();
  if (!data) throw new ActionError("Usuário não encontrado.");
  return data as { id: string; full_name: string; role: AppRole; active: boolean; company_id: string };
}

async function otherActiveAdmins(excludeId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("active", true)
    .neq("id", excludeId);
  return count ?? 0;
}

function requireAdminFor(session: Session, role: AppRole) {
  if (role === "admin" && session.profile.role !== "admin") throw new ActionError("Somente administradores podem alterar administradores.");
}

export async function updateUser(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("users", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = updateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const target = await loadTarget(id);
    requireAdminFor(session, target.role);
    requireAdminFor(session, d.role);
    if (target.role === "admin" && d.role !== "admin") {
      if (id === session.userId) return { ok: false, errors: { role: ["Você não pode remover seu próprio acesso de administrador"] }, values };
      if (target.active && (await otherActiveAdmins(id)) === 0)
        return { ok: false, errors: { role: ["A empresa precisa de ao menos um administrador ativo"] }, values };
    }
    await assertBranch(d.branch_id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: d.full_name, phone: d.phone ?? null, role: d.role, branch_id: d.branch_id ?? null })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidatePath("/app/configuracoes/usuarios");
    return { ok: true, message: "Usuário atualizado." };
  });
}

export async function setUserActive(id: string, active: boolean): Promise<ActionState> {
  return withPermission("users", "edit", async (session) => {
    const target = await loadTarget(id);
    requireAdminFor(session, target.role);
    if (!active) {
      if (id === session.userId) return { ok: false, message: "Você não pode desativar o seu próprio usuário." };
      if (target.role === "admin" && (await otherActiveAdmins(id)) === 0)
        return { ok: false, message: "A empresa precisa de ao menos um administrador ativo." };
    }
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update({ active }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    const admin = createAdminClient();
    const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : BAN_FOREVER });
    if (banErr) {
      console.error("ban", banErr);
      await supabase.from("profiles").update({ active: !active }).eq("id", id);
      return { ok: false, message: "Não foi possível atualizar o acesso do usuário. Tente novamente." };
    }
    await log(`${active ? "Reativou" : "Desativou"} o usuário ${target.full_name}`, id);
    revalidatePath("/app/configuracoes/usuarios");
    return { ok: true, message: active ? "Usuário reativado." : "Usuário desativado. O acesso foi bloqueado." };
  });
}

export async function resetUserPassword(id: string): Promise<UserActionState> {
  return withPermission("users", "edit", async (session) => {
    const target = await loadTarget(id);
    requireAdminFor(session, target.role);
    if (!target.active) return { ok: false, message: "Reative o usuário antes de redefinir a senha." };
    const password = generatePassword();
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) {
      console.error("reset", error);
      return { ok: false, message: "Não foi possível redefinir a senha." };
    }
    await log(`Redefiniu a senha do usuário ${target.full_name}`, id);
    const result: UserActionState = { ok: true, message: "Senha provisória gerada.", password };
    return result;
  });
}
