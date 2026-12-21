"use client";

import type { ChangeEvent } from "react";
import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import { fineIndicationLabels, fineSeverityLabels, options } from "@/lib/labels";
import type { ActionState } from "@/lib/types";
import { AUTHORITIES, SEVERITY_POINTS, UFS, chargeLabels } from "./constants";

type Opt = { value: string; label: string };

export function FineForm({
  action,
  defaults,
  vehicles,
  drivers,
  cancelHref,
  submitLabel = "Salvar multa",
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  vehicles: Opt[];
  drivers: Opt[];
  cancelHref: string;
  submitLabel?: string;
}) {
  function onSeverity(e: ChangeEvent<HTMLSelectElement>) {
    const pts = SEVERITY_POINTS[e.target.value];
    const el = e.currentTarget.form?.elements.namedItem("points");
    if (pts !== undefined && el instanceof HTMLInputElement) el.value = String(pts);
  }

  function onVehicle(e: ChangeEvent<HTMLSelectElement>) {
    const el = e.currentTarget.form?.elements.namedItem("plate");
    if (el instanceof HTMLInputElement) {
      el.disabled = !!e.target.value;
      if (e.target.value) el.value = "";
    }
  }

  const hasVehicle = !!defaults?.vehicle_id;

  return (
    <ActionForm action={action} defaults={defaults}>
      <FormSection title="Veículo e condutor" description="A placa é preenchida automaticamente a partir do veículo cadastrado.">
        <Select
          name="vehicle_id"
          label="Veículo"
          options={vehicles}
          placeholder="Veículo não cadastrado (informar placa)"
          onChange={onVehicle}
          wrapperClassName="sm:col-span-2"
        />
        <Input
          name="plate"
          label="Placa avulsa"
          placeholder="ABC1D23"
          maxLength={8}
          className="uppercase"
          disabled={hasVehicle}
          hint="Somente se o veículo não estiver cadastrado."
        />
        <Select name="driver_id" label="Condutor responsável" options={drivers} placeholder="Não identificado" wrapperClassName="sm:col-span-2" />
        <Select name="responsible_charge" label="Responsável pelo custo" required options={options(chargeLabels)} />
      </FormSection>

      <FormSection title="Auto de infração" description="Dados da notificação de autuação (NA) ou penalidade (NP).">
        <Input name="ait_number" label="Nº do auto de infração (AIT)" required maxLength={40} className="uppercase" placeholder="Ex.: S123456789" />
        <Input name="authority" label="Órgão autuador" required list="fine-authorities" placeholder="Ex.: DETRAN-SP" />
        <datalist id="fine-authorities">
          {AUTHORITIES.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        <Input name="infraction_code" label="Código da infração" maxLength={20} placeholder="Ex.: 745-50" />
        <Textarea name="description" label="Descrição da infração" required wrapperClassName="sm:col-span-2 xl:col-span-3" placeholder="Ex.: Transitar em velocidade superior à máxima permitida em até 20%" />
        <Input name="infraction_at" label="Data e hora da infração" type="datetime-local" required hint="Horário de Brasília." />
        <Select name="severity" label="Gravidade" required options={options(fineSeverityLabels)} placeholder="Selecione" onChange={onSeverity} />
        <Input name="points" label="Pontos na CNH" type="number" inputMode="numeric" min={0} max={50} required hint="Sugerido pela gravidade; pode ser ajustado." />
        <Input name="location" label="Local" placeholder="Rodovia, km, endereço" wrapperClassName="sm:col-span-2 xl:col-span-1" />
        <Input name="city" label="Cidade" />
        <Select name="state" label="UF" options={UFS.map((u) => ({ value: u, label: u }))} placeholder="—" />
      </FormSection>

      <FormSection title="Valores e prazos" description="Vencimentos e prazos de indicação geram alertas automáticos.">
        <Input name="amount" label="Valor da multa (R$)" type="number" inputMode="decimal" step="0.01" min={0} required />
        <Input name="discount_amount" label="Valor com desconto (R$)" type="number" inputMode="decimal" step="0.01" min={0} hint="Opcional — ex.: 20% (SNE 40%)." />
        <Input name="due_date" label="Vencimento" type="date" />
        <Input name="indication_deadline" label="Prazo para indicação do condutor" type="date" />
        <Select name="indication_status" label="Situação da indicação" required options={options(fineIndicationLabels)} />
        <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2 xl:col-span-3" />
      </FormSection>

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>{submitLabel}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
