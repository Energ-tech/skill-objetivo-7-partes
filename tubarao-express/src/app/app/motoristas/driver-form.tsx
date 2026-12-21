"use client";

import type { ChangeEvent } from "react";
import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";
import { CNH_CATEGORIES } from "./utils";

type Option = { value: string; label: string };

function maskCpfInput(e: ChangeEvent<HTMLInputElement>) {
  const d = e.target.value.replace(/\D/g, "").slice(0, 11);
  let out = d;
  if (d.length > 9) out = `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  else if (d.length > 6) out = `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  else if (d.length > 3) out = `${d.slice(0, 3)}.${d.slice(3)}`;
  e.target.value = out;
}

function maskPhoneInput(e: ChangeEvent<HTMLInputElement>) {
  const d = e.target.value.replace(/\D/g, "").slice(0, 11);
  let out = d;
  if (d.length > 10) out = `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  else if (d.length > 6) out = `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  else if (d.length > 2) out = `(${d.slice(0, 2)}) ${d.slice(2)}`;
  e.target.value = out;
}

export function DriverForm({
  action,
  defaults,
  branches,
  users,
  cancelHref,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  branches: Option[];
  users: Option[];
  cancelHref: string;
}) {
  return (
    <ActionForm action={action} defaults={defaults}>
      <FormSection title="Dados pessoais" description="Identificação e contato do motorista.">
        <Input name="name" label="Nome completo" required wrapperClassName="sm:col-span-2" maxLength={160} />
        <Input name="cpf" label="CPF" required placeholder="000.000.000-00" inputMode="numeric" maxLength={14} onChange={maskCpfInput} />
        <Input name="phone" label="Telefone / WhatsApp" placeholder="(00) 00000-0000" inputMode="tel" maxLength={15} onChange={maskPhoneInput} />
        <Input name="email" label="E-mail" type="email" placeholder="motorista@empresa.com.br" wrapperClassName="sm:col-span-2" />
      </FormSection>

      <FormSection title="Habilitação" description="A validade da CNH gera alertas automáticos 30 dias antes do vencimento.">
        <Input name="cnh_number" label="Nº de registro da CNH" inputMode="numeric" maxLength={11} />
        <Select name="cnh_category" label="Categoria" options={CNH_CATEGORIES.map((c) => ({ value: c, label: c }))} placeholder="Selecione" />
        <Input name="cnh_expiry" label="Validade da CNH" type="date" />
      </FormSection>

      <FormSection title="Vínculos" description="Unidade de lotação e acesso do motorista ao sistema (checklist e abastecimento pelo celular).">
        <Select name="branch_id" label="Unidade / filial" options={branches} placeholder="Sem unidade" />
        <Select
          name="profile_id"
          label="Usuário do sistema"
          options={users}
          placeholder={users.length ? "Sem acesso ao sistema" : "Nenhum usuário motorista disponível"}
          hint="Somente usuários com perfil Motorista ainda não vinculados."
          wrapperClassName="sm:col-span-2"
        />
        <label className="flex items-center gap-2 text-sm text-ink-700 sm:col-span-2 xl:col-span-3">
          <Input name="active" type="checkbox" /> Motorista ativo (disponível para checklists e abastecimentos)
        </label>
        <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2 xl:col-span-3" maxLength={2000} />
      </FormSection>

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>Salvar motorista</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
