"use client";

import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { ButtonLink } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";

const COMMON_SIZES = ["295/80R22.5", "275/80R22.5", "215/75R17.5", "11R22.5", "12R22.5", "385/65R22.5", "315/80R22.5", "1000R20"];

export function TireForm({
  action,
  defaults,
  branches,
  cancelHref,
  isEdit,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Record<string, unknown>;
  branches: { value: string; label: string }[];
  cancelHref: string;
  isEdit?: boolean;
}) {
  return (
    <ActionForm action={action} defaults={defaults}>
      <FormSection title="Identificação" description="Dados gravados na carcaça do pneu.">
        <Input name="serial_number" label="Nº de série" required className="uppercase" maxLength={60} />
        <Input name="fire_number" label="Nº de fogo" hint="Numeração interna marcada a fogo." maxLength={30} />
        <Input name="dot" label="DOT" placeholder="Ex.: 2524" hint="Semana e ano de fabricação." maxLength={20} />
        <Input name="brand" label="Marca" required placeholder="Ex.: Michelin" list="tire-brands" />
        <datalist id="tire-brands">
          {["Michelin", "Bridgestone", "Goodyear", "Pirelli", "Continental", "Firestone", "Dunlop", "Xbri", "Vipal (recapado)"].map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <Input name="model" label="Modelo" placeholder="Ex.: X Multi Z" />
        <Input name="size" label="Medida" required placeholder="295/80R22.5" list="tire-sizes" className="uppercase" />
        <datalist id="tire-sizes">
          {COMMON_SIZES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </FormSection>

      <FormSection title="Aquisição" description="O valor de compra compõe o custo total e o CPK do pneu.">
        <Input name="purchase_date" label="Data de aquisição" type="date" />
        <Input name="purchase_value" label="Valor de aquisição (R$)" type="number" inputMode="decimal" step="0.01" min={0} />
        <Input name="supplier" label="Fornecedor" />
        <Select name="branch_id" label="Unidade / filial" options={branches} placeholder="Sem unidade" />
        <Input name="km_initial" label="Km inicial (pneu usado)" type="number" inputMode="decimal" min={0} hint="Quilometragem já rodada antes do cadastro." />
      </FormSection>

      <FormSection title="Sulco e vida útil" description="Usados para calcular a vida restante e gerar alertas de limite.">
        <Input name="initial_tread_mm" label="Sulco inicial (mm)" type="number" inputMode="decimal" step="0.1" required />
        <Input name="min_tread_mm" label="Sulco mínimo (mm)" type="number" inputMode="decimal" step="0.1" min={1.6} required hint="Limite legal: 1,6 mm." />
        <Input
          name="current_tread_mm"
          label="Sulco atual (mm)"
          type="number"
          inputMode="decimal"
          step="0.1"
          hint={isEdit ? "Atualizado automaticamente pelas inspeções." : "Deixe vazio para pneu novo (igual ao inicial)."}
        />
        <Input name="recommended_pressure_psi" label="Pressão recomendada (psi)" type="number" inputMode="decimal" step="0.5" />
        <Input name="max_retreads" label="Máx. de recapagens" type="number" inputMode="numeric" min={0} max={10} required />
        <Input name="expected_life_km" label="Vida útil esperada (km)" type="number" inputMode="decimal" min={0} />
        <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2 xl:col-span-3" />
      </FormSection>

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>Salvar pneu</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
