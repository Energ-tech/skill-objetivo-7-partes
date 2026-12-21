import { Input, Select } from "@/components/ui/form";
import { maintenanceCategoryLabels, options } from "@/lib/labels";

export function CatalogFields() {
  return (
    <>
      <Input name="name" label="Nome do serviço" required wrapperClassName="sm:col-span-2" placeholder="Ex.: Troca de óleo do motor" />
      <Select name="category" label="Categoria" required options={options(maintenanceCategoryLabels)} />
      <Input name="estimated_cost" label="Custo estimado (R$)" type="number" inputMode="decimal" step="0.01" min={0} hint="Sugerido ao lançar o serviço em uma OS." />
      <Input name="default_interval_km" label="Intervalo padrão (km)" type="number" inputMode="decimal" min={1} />
      <Input name="default_interval_days" label="Intervalo padrão (dias)" type="number" inputMode="numeric" min={1} />
      <label className="flex items-center gap-2 text-sm text-ink-700 sm:col-span-2">
        <Input name="active" type="checkbox" /> Serviço ativo (disponível para planos e OS)
      </label>
    </>
  );
}
