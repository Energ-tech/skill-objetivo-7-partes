"use client";

import { Input, Select } from "@/components/ui/form";
import { maintenanceCategoryLabels, options } from "@/lib/labels";
import { PrefillSelect } from "../../_components/prefill-select";

type CatalogItem = { id: string; name: string; category: string; estimated_cost: number | null };
type PlanItem = { id: string; name: string };

export function ServiceFields({ catalog, plans }: { catalog: CatalogItem[]; plans: PlanItem[] }) {
  const fill = Object.fromEntries(
    catalog.map((c) => [c.id, { description: c.name, category: c.category, cost: c.estimated_cost ?? "" }]),
  );
  return (
    <>
      <PrefillSelect
        name="service_id"
        label="Serviço do catálogo"
        options={catalog.map((c) => ({ value: c.id, label: c.name }))}
        placeholder="Serviço livre (não catalogado)"
        fill={fill}
        overwriteEmpty={false}
        hint="Ao escolher, descrição e categoria são preenchidas."
        wrapperClassName="sm:col-span-2"
      />
      <Input name="description" label="Descrição do serviço" required wrapperClassName="sm:col-span-2" />
      <Select name="category" label="Categoria" required options={options(maintenanceCategoryLabels)} />
      <Input name="cost" label="Custo de mão de obra (R$)" type="number" inputMode="decimal" step="0.01" min={0} />
      <Select
        name="plan_id"
        label="Plano preventivo vinculado"
        options={plans.map((p) => ({ value: p.id, label: p.name }))}
        placeholder={plans.length ? "Nenhum" : "Veículo sem planos ativos"}
        hint="Ao concluir a OS, o plano tem a última execução atualizada."
        wrapperClassName="sm:col-span-2"
      />
      <label className="flex items-center gap-2 text-sm text-ink-700 sm:col-span-2">
        <Input name="done" type="checkbox" /> Serviço executado
      </label>
    </>
  );
}

export function PartFields() {
  return (
    <>
      <Input name="name" label="Peça / material" required wrapperClassName="sm:col-span-2" placeholder="Ex.: Filtro de óleo" />
      <Input name="part_number" label="Código / referência" />
      <Input name="quantity" label="Quantidade" type="number" inputMode="decimal" step="0.01" min={0.01} required />
      <Input name="unit_cost" label="Valor unitário (R$)" type="number" inputMode="decimal" step="0.01" min={0} />
      <p className="self-end pb-2 text-xs text-ink-500">O total (quantidade × valor) é calculado automaticamente.</p>
    </>
  );
}
