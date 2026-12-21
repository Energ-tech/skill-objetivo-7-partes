import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { requestPasswordReset } from "../actions";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-ink-950">Recuperar senha</h1>
      <p className="mt-1 text-sm text-ink-500">Informe seu e-mail para receber o link de redefinição.</p>
      <ActionForm action={requestPasswordReset} className="mt-6 space-y-4" resetOnSuccess>
        <Input name="email" type="email" label="E-mail" required />
        <SubmitButton className="w-full" pendingText="Enviando…">Enviar link</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">Voltar ao login</Link>
      </p>
    </>
  );
}
