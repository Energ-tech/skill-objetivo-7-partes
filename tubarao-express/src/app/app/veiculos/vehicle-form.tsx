"use client";

import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import { fuelTypeLabels, options, vehicleStatusLabels, vehicleTypeLabels } from "@/lib/labels";
import type { ActionState } from "@/lib/types";

export function VehicleForm({
  action,
  defaults,
  branches,
  cancelHref,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  branches: { value: string; label: string }[];
  cancelHref: string;
}) {
  return (
    <ActionForm action={action} defaults={defaults}>
      <FormSection title="Identificação" description="Dados do documento do veículo (CRLV).">
        <Input name="plate" label="Placa" required placeholder="ABC1D23" maxLength={8} className="uppercase" />
        <Select name="type" label="Tipo de veículo" required options={options(vehicleTypeLabels)} placeholder="Selecione" />
        <Input name="fleet_number" label="Nº de frota" placeholder="Opcional" />
        <Input name="brand" label="Marca" required placeholder="Ex.: Volvo" />
        <Input name="model" label="Modelo" required placeholder="Ex.: FH 540" />
        <Input name="color" label="Cor" />
        <Input name="year_manufacture" label="Ano de fabricação" type="number" inputMode="numeric" />
        <Input name="year_model" label="Ano do modelo" type="number" inputMode="numeric" />
        <Input name="renavam" label="RENAVAM" inputMode="numeric" maxLength={11} />
        <Input name="chassis" label="Chassi" maxLength={17} className="uppercase" wrapperClassName="sm:col-span-2" />
      </FormSection>

      <FormSection title="Operação" description="Situação atual e alocação do veículo.">
        <Select name="status" label="Status operacional" required options={options(vehicleStatusLabels)} />
        <Select name="branch_id" label="Unidade / filial" options={branches} placeholder="Sem unidade" />
        <Input name="odometer_km" label="Quilometragem atual (km)" type="number" inputMode="decimal" min={0} required />
        <Select name="fuel_type" label="Combustível" options={options(fuelTypeLabels)} placeholder="Não se aplica" />
        <Input name="tank_capacity_l" label="Capacidade do tanque (L)" type="number" inputMode="decimal" step="0.1" />
        <Input name="expected_km_per_l" label="Consumo esperado (km/L)" type="number" inputMode="decimal" step="0.01" hint="Usado para detectar consumo fora do padrão." />
      </FormSection>

      <FormSection title="Pneus" description="Posições usadas no mapa de pneus. Ex.: DE, DD, TE1E, TE1I, TD1I, TD1E.">
        <Input name="axle_count" label="Número de eixos" type="number" inputMode="numeric" min={1} max={12} />
        <Textarea
          name="tire_positions"
          label="Posições de pneus"
          wrapperClassName="sm:col-span-2"
          placeholder="DE, DD, TE1E, TE1I, TD1I, TD1E"
          hint="Separe por vírgula. Deixe vazio para veículos sem controle de pneus."
        />
      </FormSection>

      <FormSection title="Aquisição" description="Informações patrimoniais.">
        <Input name="acquisition_date" label="Data de aquisição" type="date" />
        <Input name="acquisition_value" label="Valor de aquisição (R$)" type="number" inputMode="decimal" step="0.01" min={0} />
        <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2 xl:col-span-3" />
      </FormSection>

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>Salvar veículo</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
