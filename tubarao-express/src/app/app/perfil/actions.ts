"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, formToObject, valuesOf, zodErrors, zRequired } from "@/lib/actions";
import { env } from "@/lib/env";
import type { ActionState } from "@/lib/types";

const profileSchema = z.object({
  full_name: zRequired("Nome", 160).refine((v) => v.trim().length >= 2, "Informe o nome completo"),
  phone: z
    .string()
    .optional()
    .refine((v) => !v || /^[0-9()+\-\s]{8,20}$/.test(v), "Telefone inválido (ex.: (11) 99999-9999)"),
});

export async function updateMyProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  const values = valuesOf(fd);
  const parsed = profileSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_own_profile", { p_full_name: parsed.data.full_name, p_phone: parsed.data.phone ?? null });
  if (error) return { ok: false, message: dbErrorMessage(error), values };
  revalidatePath("/app", "layout");
  return { ok: true, message: "Perfil atualizado." };
}

const passwordSchema = z
  .object({
    current_password: z.string({ error: "Informe a senha atual" }).min(1, "Informe a senha atual"),
    password: z
      .string({ error: "Informe a nova senha" })
      .min(8, "A senha deve ter pelo menos 8 caracteres")
      .max(72, "Máximo de 72 caracteres")
      .regex(/[A-Za-z]/, "Use ao menos uma letra")
      .regex(/[0-9]/, "Use ao menos um número"),
    password_confirm: z.string({ error: "Confirme a nova senha" }),
  })
  .refine((d) => d.password === d.password_confirm, { path: ["password_confirm"], message: "As senhas não conferem" })
  .refine((d) => d.password !== d.current_password, { path: ["password"], message: "A nova senha deve ser diferente da atual" });

export async function changeMyPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  if (!session.email) return { ok: false, message: "Usuário sem e-mail cadastrado." };
  const parsed = passwordSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error) };

  // Confere a senha atual sem alterar a sessão do navegador.
  const verifier = createPlainClient(env.supabaseUrl(), env.supabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: authError } = await verifier.auth.signInWithPassword({ email: session.email, password: parsed.data.current_password });
  if (authError) return { ok: false, errors: { current_password: ["Senha atual incorreta"] } };
  await verifier.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { ok: false, errors: { password: ["Senha fraca. Use letras, números e símbolos."] } };
    if (error.code === "same_password") return { ok: false, errors: { password: ["A nova senha deve ser diferente da atual"] } };
    console.error(error);
    return { ok: false, message: "Não foi possível alterar a senha. Tente novamente." };
  }
  await supabase.rpc("log_action", { p_action: "CUSTOM", p_table: "auth", p_record: session.userId, p_description: "Alterou a própria senha" });
  return { ok: true, message: "Senha alterada com sucesso." };
}
