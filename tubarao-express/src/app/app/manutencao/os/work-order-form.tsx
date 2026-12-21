"use client";

import { ActionForm, Field, FormActions, FormSection, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import { options, workOrderPriorityLabels, workOrderTypeLabels } from "@/lib/labels";
import type { ActionState } from "@/lib/types";
import { PrefillSelect } from "../_components/prefill-select";

type Opt = { value: string; label: string };

export function WorkOrderForm({
  action,
  defaults,
  vehicles,
  vehicleKm,
  vehicleLabel,
  users,
  cancelHref,
  completed,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  /** Lista de veículos (somente na criação). */
  vehicles?: Opt[];
  vehicleKm?: Record<string, number>;
  /** Veículo fixo (edição). */
  vehicleLabel?: string;
  users: Opt[];
  cancelHref: string;
  completed?: boolean;
}) {
  const fill = Object.fromEntries(Object.entries(vehicleKm ?? {}).map(([id, km]) => [id, { odometer_km: km }]));
  return (
    <ActionForm action={action} defaults={defaults}>
      <FormSection title="Veículo e classificação" description="Qual veículo, o tipo de manutenção e a urgência.">
        {vehicles ? (
          <PrefillSelect
            name="vehicle_id"
            label="Veículo"
            required
            options={vehicles}
            placeholder="Selecione o veículo"
            fill={fill}
            wrapperClassName="sm:col-span-2 xl:col-span-3"
          />
        ) : (
          <Field label="Veículo" className="sm:col-span-2 xl:col-span-3">
            <p className="input flex items-center bg-ink-50 text-ink-700">{vehicleLabel}</p>
          </Field>
        )}
        <Select name="type" label="Tipo" required options={options(workOrderTypeLabels)} />
        <Select name="priority" label="Prioridade" required options={options(workOrderPriorityLabels)} />
        {!completed && (
          <Input
            name="odometer_km"
            label="Hodômetro na abertura (km)"
            type="number"
            inputMode="decimal"
            min={0}
            hint="Preenchido com a quilometragem atual do veículo."
          />
        )}
      </FormSection>

      <FormSection title="Problema e serviços" description="Descreva o defeito relatado e o que deve ser feito.">
        <Textarea
          name="problem_description"
          label="Descrição do problema"
          required
          wrapperClassName="sm:col-span-2 xl:col-span-3"
          placeholder="Ex.: Ruído na suspensão dianteira ao passar em lombadas"
        />
        <Textarea
          name="requested_services"
          label="Serviços solicitados"
          wrapperClassName="sm:col-span-2 xl:col-span-3"
          placeholder="Ex.: Verificar buchas e amortecedores; trocar se necessário"
          hint="Os serviços executados e seus custos são lançados no detalhe da OS."
        />
      </FormSection>

      <FormSection title="Execução" description="Quem executa, onde e até quando.">
        <Select name="responsible_id" label="Responsável (usuário)" options={users} placeholder="Nenhum" />
        <Input name="responsible_name" label="Responsável (nome livre)" placeholder="Ex.: mecânico terceirizado" />
        <Input name="workshop" label="Oficina" placeholder="Interna ou nome da oficina" />
        <Input name="due_at" label="Prazo previsto" type="date" hint="OS em aberto após o prazo geram alerta." />
      </FormSection>

      {completed && (
        <FormSection title="Conclusão" description="Dados informados ao concluir a OS.">
          <Input name="invoice_number" label="Nº da nota fiscal" />
          <Textarea name="solution_notes" label="Notas da solução" wrapperClassName="sm:col-span-2 xl:col-span-3" />
        </FormSection>
      )}

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>{vehicles ? "Abrir OS" : "Salvar alterações"}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
