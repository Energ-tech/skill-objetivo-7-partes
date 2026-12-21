"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { zodErrors, valuesOf } from "@/lib/actions";
import type { ActionState } from "@/lib/types";
import { env } from "@/lib/env";

const loginSchema = z.object({
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(1, "Informe a senha"),
  next: z.string().optional(),
});

function safeNext(next?: string) {
  return next && next.startsWith("/app") && !next.startsWith("//") ? next : "/app";
}

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = valuesOf(fd);
  delete values.password;
  const parsed = loginSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    const msg = /confirm/i.test(error.message)
      ? "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada."
      : "E-mail ou senha incorretos.";
    return { ok: false, message: msg, values };
  }
  await supabase.rpc("log_action", { p_action: "LOGIN", p_table: "auth", p_record: null, p_description: "Entrou no sistema" });
  redirect(safeNext(parsed.data.next));
}

const passwordRule = z
  .string()
  .min(8, "A senha deve ter pelo menos 8 caracteres")
  .regex(/[A-Za-z]/, "A senha deve conter letras")
  .regex(/[0-9]/, "A senha deve conter números");

const signupSchema = z.object({
  full_name: z.string().min(3, "Informe seu nome completo").max(120),
  company_name: z.string().min(2, "Informe o nome da empresa").max(160),
  cnpj: z
    .string()
    .optional()
    .transform((v) => (v ? v.replace(/\D/g, "") : undefined))
    .refine((v) => !v || v.length === 14, "CNPJ deve ter 14 dígitos"),
  email: z.email("Informe um e-mail válido"),
  password: passwordRule,
  consent: z.literal("on", { error: "É necessário aceitar os termos e a política de privacidade" }),
});

export async function signup(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = valuesOf(fd);
  delete values.password;
  const raw = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, v === "" ? undefined : v]));
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
  const d = parsed.data;
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? env.siteUrl();
  const { data, error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
      data: { full_name: d.full_name, company_name: d.company_name, cnpj: d.cnpj ?? null },
    },
  });
  if (error) {
    const msg = /registered|exists/i.test(error.message) ? "Este e-mail já está cadastrado." : "Não foi possível criar a conta. Tente novamente.";
    return { ok: false, message: msg, values };
  }
  if (!data.session) {
    return { ok: true, message: "Conta criada! Enviamos um link de confirmação para o seu e-mail.", redirectTo: "/login?confirm=1" };
  }
  const { error: rpcError } = await supabase.rpc("create_company_with_admin", {
    p_company_name: d.company_name,
    p_full_name: d.full_name,
    p_cnpj: d.cnpj ?? null,
  });
  if (rpcError) return { ok: false, message: "Conta criada, mas houve erro ao configurar a empresa. Entre novamente para concluir.", values };
  redirect("/app?bemvindo=1");
}

const onboardingSchema = signupSchema.pick({ full_name: true, company_name: true, cnpj: true });

export async function completeOnboarding(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = valuesOf(fd);
  const raw = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, v === "" ? undefined : v]));
  const parsed = onboardingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_company_with_admin", {
    p_company_name: parsed.data.company_name,
    p_full_name: parsed.data.full_name,
    p_cnpj: parsed.data.cnpj ?? null,
  });
  if (error && !/profile_already_exists/.test(error.message)) return { ok: false, message: "Não foi possível configurar a empresa.", values };
  redirect("/app?bemvindo=1");
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "");
  if (!z.email().safeParse(email).success) return { ok: false, errors: { email: ["Informe um e-mail válido"] }, values: { email } };
  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? env.siteUrl();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/redefinir-senha` });
  // Resposta idêntica para e-mails existentes ou não (evita enumeração de usuários)
  return { ok: true, message: "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const parsed = passwordRule.safeParse(password);
  if (!parsed.success) return { ok: false, errors: { password: [parsed.error.issues[0].message] } };
  if (password !== confirm) return { ok: false, errors: { confirm: ["As senhas não conferem"] } };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: "Link expirado ou inválido. Solicite uma nova redefinição." };
  return { ok: true, message: "Senha alterada com sucesso.", redirectTo: "/app" };
}
