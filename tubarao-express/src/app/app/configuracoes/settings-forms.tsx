"use client";

import { Pencil, Plus } from "lucide-react";
import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton } from "@/components/ui/form";
import { DialogForm } from "@/components/ui/dialog-form";
import { saveBranch, updateCompany } from "./actions";
import { UF_OPTIONS } from "./_shared";

export function CompanyForm({ defaults, readOnly }: { defaults: Record<string, unknown>; readOnly: boolean }) {
  return (
    <ActionForm action={updateCompany} defaults={defaults}>
      <fieldset disabled={readOnly}>
        <FormSection title="Identificação" description="Dados usados em relatórios e documentos.">
          <Input name="name" label="Razão social" required wrapperClassName="sm:col-span-2" />
          <Input name="trade_name" label="Nome fantasia" />
          <Input name="cnpj" label="CNPJ" inputMode="numeric" placeholder="00.000.000/0000-00" />
        </FormSection>
        <FormSection title="Contato" description="Canal oficial da empresa.">
          <Input name="phone" label="Telefone" inputMode="tel" placeholder="(11) 3333-4444" />
          <Input name="email" label="E-mail" type="email" placeholder="contato@empresa.com.br" />
          <Input name="city" label="Cidade" />
          <Select name="state" label="UF" options={UF_OPTIONS} placeholder="Selecione" />
        </FormSection>
        <FormSection title="Encarregado de dados (DPO)" description="Contato exibido aos usuários para solicitações da LGPD.">
          <Input name="dpo_name" label="Nome do encarregado" />
          <Input name="dpo_email" label="E-mail do encarregado" type="email" placeholder="privacidade@empresa.com.br" />
        </FormSection>
      </fieldset>
      {!readOnly && (
        <FormActions>
          <SubmitButton>Salvar dados da empresa</SubmitButton>
        </FormActions>
      )}
    </ActionForm>
  );
}

export function BranchDialog({ branch }: { branch?: { id: string; name: string; city: string | null; state: string | null } }) {
  return (
    <DialogForm
      trigger={branch ? <><Pencil /> Editar</> : <><Plus /> Nova unidade</>}
      title={branch ? "Editar unidade" : "Nova unidade"}
      description="Filiais, bases operacionais ou garagens da empresa."
      action={saveBranch.bind(null, branch?.id ?? null)}
      defaults={branch ? { name: branch.name, city: branch.city, state: branch.state } : undefined}
      variant={branch ? "ghost" : "primary"}
      size={branch ? "sm" : "md"}
      dialogSize="md"
    >
      <Input name="name" label="Nome da unidade" required wrapperClassName="sm:col-span-2" placeholder="Ex.: Filial Campinas" />
      <Input name="city" label="Cidade" />
      <Select name="state" label="UF" options={UF_OPTIONS} placeholder="Selecione" />
    </DialogForm>
  );
}
