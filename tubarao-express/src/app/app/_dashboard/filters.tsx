"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { PERIODS } from "./period";

type Opt = { value: string; label: string };

/** Filtros do dashboard (GET): período, veículo, unidade e categoria de custo. */
export function DashboardFilters({
  period, from, to, vehicle, branch, category, vehicles, branches, categories, hasFilters,
}: {
  period: string; from: string; to: string; vehicle: string; branch: string; category: string;
  vehicles: Opt[]; branches: Opt[]; categories: Opt[]; hasFilters: boolean;
}) {
  const [p, setP] = useState(period);
  return (
    <form method="get" action="/app" className="card mb-6 flex flex-wrap items-end gap-3 p-3">
      <span className="hidden items-center gap-1.5 self-center pr-1 text-xs font-semibold uppercase tracking-wide text-ink-500 sm:flex">
        <SlidersHorizontal className="size-4" /> Filtros
      </span>
      <label className="flex min-w-40 flex-1 flex-col gap-1 sm:flex-none">
        <span className="text-[11px] font-semibold text-ink-600">Período</span>
        <select name="periodo" value={p} onChange={(e) => setP(e.target.value)} className="input">
          {PERIODS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      {p === "custom" && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-ink-600">De</span>
            <input type="date" name="de" defaultValue={from} className="input" required />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-ink-600">Até</span>
            <input type="date" name="ate" defaultValue={to} className="input" required />
          </label>
        </>
      )}
      {vehicles.length > 0 && (
        <label className="flex min-w-44 flex-1 flex-col gap-1 sm:flex-none">
          <span className="text-[11px] font-semibold text-ink-600">Veículo</span>
          <select name="veiculo" defaultValue={vehicle} className="input">
            <option value="">Todos os veículos</option>
            {vehicles.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      )}
      {branches.length > 1 && (
        <label className="flex min-w-40 flex-1 flex-col gap-1 sm:flex-none">
          <span className="text-[11px] font-semibold text-ink-600">Unidade</span>
          <select name="unidade" defaultValue={branch} className="input">
            <option value="">Todas as unidades</option>
            {branches.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      )}
      <label className="flex min-w-40 flex-1 flex-col gap-1 sm:flex-none">
        <span className="text-[11px] font-semibold text-ink-600">Categoria de custo</span>
        <select name="categoria" defaultValue={category} className="input">
          <option value="">Todas as categorias</option>
          {categories.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="h-9 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white hover:bg-ink-800">Aplicar</button>
        {hasFilters && (
          <Link href="/app" className="h-9 rounded-lg px-3 text-sm leading-9 text-ink-600 hover:bg-ink-100">Limpar</Link>
        )}
      </div>
    </form>
  );
}
