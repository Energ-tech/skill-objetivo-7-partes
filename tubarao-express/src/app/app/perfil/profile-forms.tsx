"use client";

import { ActionForm, Input, SubmitButton } from "@/components/ui/form";
import { changeMyPassword, updateMyProfile } from "./actions";

export function ProfileForm({ defaults }: { defaults: Record<string, unknown> }) {
  return (
    <ActionForm action={updateMyProfile} defaults={defaults}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="full_name" label="Nome completo" required autoComplete="name" />
        <Input name="phone" label="Telefone" placeholder="(11) 99999-9999" autoComplete="tel" inputMode="tel" />
      </div>
      <div className="mt-5 flex justify-end">
        <SubmitButton>Salvar dados</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changeMyPassword} resetOnSuccess>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input name="current_password" type="password" label="Senha atual" required autoComplete="current-password" />
        <Input name="password" type="password" label="Nova senha" required autoComplete="new-password" hint="Mínimo 8 caracteres, com letras e números." />
        <Input name="password_confirm" type="password" label="Confirmar nova senha" required autoComplete="new-password" />
      </div>
      <div className="mt-5 flex justify-end">
        <SubmitButton pendingText="Alterando…">Alterar senha</SubmitButton>
      </div>
    </ActionForm>
  );
}
