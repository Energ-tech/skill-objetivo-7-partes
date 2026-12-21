import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { completeOnboarding } from "../actions";
import { getAuthUser, getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Configurar empresa" };

export default async function OnboardingPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (await getSession()) redirect("/app");
  const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-ink-950">Configure sua empresa</h1>
      <p className="mt-1 text-sm text-ink-500">Último passo: confirme os dados da empresa para começar.</p>
      <ActionForm
        action={completeOnboarding}
        className="mt-6 space-y-4"
        defaults={{ full_name: meta.full_name, company_name: meta.company_name, cnpj: meta.cnpj }}
      >
        <Input name="full_name" label="Seu nome completo" required />
        <Input name="company_name" label="Nome da empresa" required />
        <Input name="cnpj" label="CNPJ" hint="Opcional" />
        <SubmitButton className="w-full">Concluir</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-xs text-ink-500">
        Foi convidado por uma empresa? Peça ao administrador para verificar seu acesso.
      </p>
    </>
  );
}
