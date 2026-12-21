"use client";

import type { ChangeEvent } from "react";
import { Select } from "@/components/ui/form";

/**
 * Select que, ao mudar, preenche outros campos do mesmo formulário (por `name`).
 * `fill[valor] = { campo: valor }`. Campos vazios na origem não sobrescrevem, exceto se `overwriteEmpty`.
 */
export function PrefillSelect({
  fill,
  overwriteEmpty = true,
  ...props
}: Parameters<typeof Select>[0] & { fill: Record<string, Record<string, string | number | null | undefined>>; overwriteEmpty?: boolean }) {
  function onChange(e: ChangeEvent<HTMLSelectElement>) {
    const form = e.currentTarget.form;
    const data = fill[e.currentTarget.value];
    if (!form || !data) return;
    for (const [field, value] of Object.entries(data)) {
      const el = form.elements.namedItem(field);
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) continue;
      if ((value === null || value === undefined || value === "") && !overwriteEmpty) continue;
      el.value = value === null || value === undefined ? "" : String(value);
    }
  }
  return <Select {...props} onChange={onChange} />;
}
