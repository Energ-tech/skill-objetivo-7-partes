import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { login } from "../actions";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const demo = sp.demo === "1" && env.demoEmail;
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-ink-950">Acessar o sistema</h1>
      <p className="mt-1 text-sm text-ink-500">Entre com seu e-mail e senha corporativos.</p>
      {sp.confirm === "1" && (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Conta criada. Confirme seu e-mail pelo link enviado e depois faça login.
        </div>
      )}
      {demo && (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Ambiente de demonstração.</strong> Os dados são fictícios. Credenciais já preenchidas abaixo.
        </div>
      )}
      <ActionForm action={login} className="mt-6 space-y-4" defaults={demo ? { email: env.demoEmail } : undefined}>
        <input type="hidden" name="next" value={next ?? ""} />
        <Input name="email" type="email" label="E-mail" autoComplete="email" required placeholder="voce@empresa.com.br" />
        <Input
          name="password"
          type="password"
          label="Senha"
          autoComplete="current-password"
          required
          defaultValue={demo ? env.demoPassword : undefined}
        />
        <div className="flex justify-end">
          <Link href="/recuperar-senha" className="text-xs font-medium text-brand-700 hover:underline">
            Esqueci minha senha
          </Link>
        </div>
        <SubmitButton className="w-full" pendingText="Entrando…">
          Entrar
        </SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-ink-500">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-brand-700 hover:underline">
          Cadastre sua empresa
        </Link>
      </p>
    </>
  );
}
