"use client";

import { useState } from "react";
import { Input, Select, useFormCtx } from "@/components/ui/form";
import { maintenanceCategoryLabels, options } from "@/lib/labels";
import { PrefillSelect } from "../_components/prefill-select";

export type CatalogOpt = {
  id: string;
  name: string;
  category: string;
  default_interval_km: number | null;
  default_interval_days: number | null;
};
type Opt = { value: string; label: string };

export function PlanFields({ vehicles, catalog }: { vehicles: Opt[]; catalog: CatalogOpt[] }) {
  const fill = Object.fromEntries(
    catalog.map((c) => [
      c.id,
      { name: c.name, category: c.category, interval_km: c.default_interval_km ?? "", interval_days: c.default_interval_days ?? "" },
    ]),
  );
  return (
    <>
      <Select name="vehicle_id" label="Veículo" required options={vehicles} placeholder="Selecione o veículo" wrapperClassName="sm:col-span-2" />
      <PrefillSelect
        name="service_id"
        label="Serviço do catálogo"
        options={catalog.map((c) => ({ value: c.id, label: c.name }))}
        placeholder="Nenhum (nome livre)"
        fill={fill}
        hint="Preenche nome, categoria e intervalos padrão."
        wrapperClassName="sm:col-span-2"
      />
      <Input name="name" label="Nome do serviço" required placeholder="Ex.: Troca de óleo do motor" />
      <Select name="category" label="Categoria" required options={options(maintenanceCategoryLabels)} />
      <Input name="interval_km" label="Intervalo (km)" type="number" inputMode="decimal" min={1} hint="Informe km e/ou dias." />
      <Input name="interval_days" label="Intervalo (dias)" type="number" inputMode="numeric" min={1} />
      <Input name="last_done_km" label="Última execução (km)" type="number" inputMode="decimal" min={0} hint="Vazio = considera 0 km." />
      <Input name="last_done_at" label="Última execução (data)" type="date" hint="Necessária para o controle por dias." />
      <Input name="alert_before_km" label="Alertar com antecedência de (km)" type="number" inputMode="decimal" min={0} />
      <Input name="alert_before_days" label="Alertar com antecedência de (dias)" type="number" inputMode="numeric" min={0} />
    </>
  );
}

export function BulkFields({ vehicles, catalog }: { vehicles: Opt[]; catalog: CatalogOpt[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { state } = useFormCtx();
  const vehiclesError = state.errors?.vehicles?.[0];
  const all = selected.size === vehicles.length && vehicles.length > 0;
  const fill = Object.fromEntries(
    catalog.map((c) => [c.id, { interval_km: c.default_interval_km ?? "", interval_days: c.default_interval_days ?? "" }]),
  );
  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  return (
    <>
      <PrefillSelect
        name="service_id"
        label="Serviço do catálogo"
        required
        options={catalog.map((c) => ({ value: c.id, label: c.name }))}
        placeholder="Selecione o serviço"
        fill={fill}
        wrapperClassName="sm:col-span-2"
      />
      <Input name="interval_km" label="Intervalo (km)" type="number" inputMode="decimal" min={1} hint="Padrão do catálogo; ajuste se preciso." />
      <Input name="interval_days" label="Intervalo (dias)" type="number" inputMode="numeric" min={1} />
      <Input name="alert_before_km" label="Antecedência do alerta (km)" type="number" inputMode="decimal" min={0} />
      <Input name="alert_before_days" label="Antecedência do alerta (dias)" type="number" inputMode="numeric" min={0} />
      <label className="flex items-start gap-2 text-sm text-ink-700 sm:col-span-2">
        <Input name="use_current" type="checkbox" className="mt-0.5" />
        <span>
          Considerar como última execução o km atual de cada veículo e a data de hoje
          <span className="block text-xs text-ink-500">Desmarcado, a contagem parte de 0 km e o controle por dias só começa após a primeira execução.</span>
        </span>
      </label>
      <fieldset className="sm:col-span-2">
        <div className="mb-2 flex items-center justify-between">
          <legend className="text-xs font-semibold text-ink-700">
            Veículos <span className="text-brand-600">*</span> <span className="font-normal text-ink-500">({selected.size} selecionado(s))</span>
          </legend>
          <button
            type="button"
            className="text-xs font-medium text-brand-700 hover:underline"
            onClick={() => setSelected(all ? new Set() : new Set(vehicles.map((v) => v.value)))}
          >
            {all ? "Desmarcar todos" : "Selecionar todos"}
          </button>
        </div>
        <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-ink-200 p-2">
          {vehicles.map((v) => (
            <label key={v.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-ink-50">
              <input
                type="checkbox"
                name="vehicles[]"
                value={v.value}
                checked={selected.has(v.value)}
                onChange={() => toggle(v.value)}
                className="size-4 accent-brand-600"
              />
              {v.label}
            </label>
          ))}
        </div>
        {vehiclesError && <p className="mt-1 text-xs font-medium text-brand-700">{vehiclesError}</p>}
        <p className="mt-1 text-xs text-ink-500">Veículos que já possuem plano ativo deste serviço são ignorados.</p>
      </fieldset>
    </>
  );
}
