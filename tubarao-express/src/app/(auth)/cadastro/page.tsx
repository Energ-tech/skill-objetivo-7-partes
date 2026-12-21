import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { FieldError } from "@/components/ui/field-error";
import { signup } from "../actions";

export const metadata: Metadata = { title: "Cadastrar empresa" };

export default function SignupPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-ink-950">Cadastre sua empresa</h1>
      <p className="mt-1 text-sm text-ink-500">Crie a conta da empresa. Você será o administrador e poderá convidar sua equipe.</p>
      <ActionForm action={signup} className="mt-6 space-y-4">
        <Input name="full_name" label="Seu nome completo" autoComplete="name" required />
        <Input name="company_name" label="Nome da empresa" autoComplete="organization" required />
        <Input name="cnpj" label="CNPJ" inputMode="numeric" placeholder="00.000.000/0000-00" hint="Opcional" />
        <Input name="email" type="email" label="E-mail" autoComplete="email" required />
        <Input name="password" type="password" label="Senha" autoComplete="new-password" required hint="Mínimo 8 caracteres, com letras e números." />
        <label className="flex items-start gap-2 text-xs text-ink-600">
          <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-brand-600" />
          <span>
            Li e aceito os{" "}
            <Link href="/privacidade" className="font-medium text-brand-700 underline" target="_blank">
              termos de uso e a política de privacidade
            </Link>{" "}
            (LGPD).
          </span>
        </label>
        <FieldError name="consent" />
        <SubmitButton className="w-full" pendingText="Criando conta…">
          Criar conta
        </SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-ink-500">
        Já tem conta?{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}

