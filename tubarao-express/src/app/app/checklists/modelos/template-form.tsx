"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { ActionForm, FormActions, FormSection, Input, Select, SubmitButton, useFormCtx } from "@/components/ui/form";
import { Button, ButtonLink } from "@/components/ui/button";
import { checklistKindLabels, options, vehicleTypeLabels } from "@/lib/labels";
import { cn } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import type { TemplateItem } from "../shared";

function newId() {
  return `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

type Section = { key: string; name: string; items: TemplateItem[] };

function toSections(items: TemplateItem[]): Section[] {
  const out: Section[] = [];
  for (const it of items) {
    let s = out.find((x) => x.name === it.section);
    if (!s) {
      s = { key: newId(), name: it.section, items: [] };
      out.push(s);
    }
    s.items.push(it);
  }
  return out;
}

function ItemsError() {
  const { state } = useFormCtx();
  const err = state.errors?.items?.[0];
  return err ? <p className="text-sm font-medium text-brand-700">{err}</p> : null;
}

export function TemplateForm({
  action,
  defaults,
  initialItems,
  cancelHref,
  version,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults: Record<string, unknown>;
  initialItems: TemplateItem[];
  cancelHref: string;
  version?: number;
}) {
  const [sections, setSections] = useState<Section[]>(() =>
    initialItems.length ? toSections(initialItems) : [{ key: newId(), name: "", items: [{ id: newId(), section: "", label: "", required: true, critical: false }] }],
  );
  const selectedTypes = new Set((defaults.vehicle_types as string[] | undefined) ?? []);

  const flat: TemplateItem[] = sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.name.trim(), label: i.label.trim() })));
  const total = flat.length;
  const criticals = flat.filter((i) => i.critical).length;

  function update(fn: (draft: Section[]) => Section[]) {
    setSections((prev) => fn(prev.map((s) => ({ ...s, items: [...s.items] }))));
  }
  function move<T>(arr: T[], from: number, to: number) {
    if (to < 0 || to >= arr.length) return arr;
    const copy = [...arr];
    const [x] = copy.splice(from, 1);
    copy.splice(to, 0, x);
    return copy;
  }

  return (
    <ActionForm action={action} defaults={defaults}>
      <input type="hidden" name="items" value={JSON.stringify(flat)} />
      <FormSection title="Dados do modelo" description="Nome exibido ao motorista e quando o checklist deve ser usado.">
        <Input name="name" label="Nome do modelo" required placeholder="Ex.: Checklist de saída" wrapperClassName="sm:col-span-2" />
        <Select name="kind" label="Tipo" required options={options(checklistKindLabels)} />
        <div className="space-y-1.5 sm:col-span-2 xl:col-span-3">
          <span className="block text-xs font-semibold text-ink-700">Tipos de veículo aplicáveis</span>
          <div className="flex flex-wrap gap-2">
            {Object.entries(vehicleTypeLabels).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-ink-200 px-3 py-1.5 text-sm has-checked:border-brand-600 has-checked:bg-brand-50">
                <input type="checkbox" name="vehicle_types[]" value={value} defaultChecked={selectedTypes.has(value)} className="size-4 accent-brand-600" />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-ink-500">Deixe todos desmarcados para usar o modelo em qualquer veículo.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <Input name="active" type="checkbox" /> Modelo ativo (disponível para preenchimento)
        </label>
      </FormSection>

      <section className="space-y-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-ink-900">Itens de verificação</h3>
            <p className="mt-1 text-xs text-ink-500">
              {total} {total === 1 ? "item" : "itens"} · {criticals} crítico(s). Itens críticos com problema geram OS com prioridade urgente.
              {version ? ` Alterar os itens cria a versão ${version + 1}.` : ""}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => update((d) => [...d, { key: newId(), name: "", items: [{ id: newId(), section: "", label: "", required: true, critical: false }] }])}
          >
            <Plus /> Nova seção
          </Button>
        </div>
        <ItemsError />

        {sections.map((s, si) => (
          <div key={s.key} className="rounded-xl border border-ink-200 bg-ink-50/40">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 p-3">
              <input
                aria-label={`Nome da seção ${si + 1}`}
                className="input min-w-48 flex-1 font-semibold"
                placeholder="Nome da seção (ex.: Pneus)"
                value={s.name}
                onChange={(e) => update((d) => ((d[si].name = e.target.value), d))}
              />
              <Button type="button" variant="ghost" size="icon" aria-label="Mover seção para cima" disabled={si === 0} onClick={() => update((d) => move(d, si, si - 1))}>
                <ArrowUp />
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Mover seção para baixo" disabled={si === sections.length - 1} onClick={() => update((d) => move(d, si, si + 1))}>
                <ArrowDown />
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Remover seção" disabled={sections.length === 1} onClick={() => update((d) => d.filter((_, i) => i !== si))}>
                <Trash2 />
              </Button>
            </div>
            <ul className="divide-y divide-ink-100">
              {s.items.map((it, ii) => (
                <li key={it.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                  <input
                    aria-label="Descrição do item"
                    className="input flex-1"
                    placeholder="Descrição do item (ex.: Calibragem dos pneus)"
                    value={it.label}
                    onChange={(e) => update((d) => ((d[si].items[ii] = { ...it, label: e.target.value }), d))}
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    <label className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ink-700">
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        checked={it.required}
                        onChange={(e) => update((d) => ((d[si].items[ii] = { ...it, required: e.target.checked }), d))}
                      />
                      Obrigatório
                    </label>
                    <label className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-xs", it.critical ? "bg-brand-50 text-brand-700" : "text-ink-700")}>
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        checked={it.critical}
                        onChange={(e) => update((d) => ((d[si].items[ii] = { ...it, critical: e.target.checked }), d))}
                      />
                      <ShieldAlert className="size-3.5" /> Crítico
                    </label>
                    <Button type="button" variant="ghost" size="icon" aria-label="Mover item para cima" disabled={ii === 0} onClick={() => update((d) => ((d[si].items = move(d[si].items, ii, ii - 1)), d))}>
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Mover item para baixo"
                      disabled={ii === s.items.length - 1}
                      onClick={() => update((d) => ((d[si].items = move(d[si].items, ii, ii + 1)), d))}
                    >
                      <ArrowDown />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Remover item" onClick={() => update((d) => ((d[si].items = d[si].items.filter((_, i) => i !== ii)), d))}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="p-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => update((d) => (d[si].items.push({ id: newId(), section: s.name, label: "", required: true, critical: false }), d))}
              >
                <Plus /> Adicionar item
              </Button>
            </div>
          </div>
        ))}
      </section>

      <FormActions>
        <ButtonLink href={cancelHref} variant="outline">
          Cancelar
        </ButtonLink>
        <SubmitButton>Salvar modelo</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
