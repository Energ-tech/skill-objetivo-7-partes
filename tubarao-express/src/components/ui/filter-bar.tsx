import Link from "next/link";
import { Search } from "lucide-react";
import type { ReactNode } from "react";

/** Barra de filtros via GET (funciona sem JavaScript). */
export function FilterBar({
  basePath,
  q,
  placeholder = "Buscar…",
  children,
  hasFilters,
}: {
  basePath: string;
  q?: string;
  placeholder?: string;
  children?: ReactNode;
  hasFilters?: boolean;
}) {
  return (
    <form method="get" action={basePath} className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-3">
      <div className="relative min-w-52 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
        <input name="q" defaultValue={q} placeholder={placeholder} className="input pl-9" />
      </div>
      {children}
      <button type="submit" className="h-9 rounded-lg bg-ink-900 px-4 text-sm font-medium text-white hover:bg-ink-800">
        Filtrar
      </button>
      {hasFilters && (
        <Link href={basePath} className="h-9 rounded-lg px-3 text-sm leading-9 text-ink-600 hover:bg-ink-100">
          Limpar
        </Link>
      )}
    </form>
  );
}

export function FilterSelect({
  name,
  value,
  options,
  placeholder,
}: {
  name: string;
  value?: string;
  options: { value: string; label: string }[];
  placeholder: string;
}) {
  return (
    <select name={name} defaultValue={value ?? ""} className="input w-auto min-w-40">
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
