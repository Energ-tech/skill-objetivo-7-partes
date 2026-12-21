import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { updatePassword } from "../actions";
import { getAuthUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Nova senha" };

export default async function ResetPage() {
  if (!(await getAuthUser())) redirect("/recuperar-senha");
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-ink-950">Definir nova senha</h1>
      <ActionForm action={updatePassword} className="mt-6 space-y-4">
        <Input name="password" type="password" label="Nova senha" autoComplete="new-password" required hint="Mínimo 8 caracteres, com letras e números." />
        <Input name="confirm" type="password" label="Confirmar nova senha" autoComplete="new-password" required />
        <SubmitButton className="w-full">Salvar nova senha</SubmitButton>
      </ActionForm>
    </>
  );
}
