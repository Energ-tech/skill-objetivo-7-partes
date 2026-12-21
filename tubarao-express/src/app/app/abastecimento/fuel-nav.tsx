import Link from "next/link";
import { BarChart3, List } from "lucide-react";
import { cn } from "@/lib/format";

/** Abas do módulo: Lançamentos | Indicadores. */
export function FuelNav({ active }: { active: "lancamentos" | "indicadores" }) {
  const items = [
    { key: "lancamentos", label: "Lançamentos", href: "/app/abastecimento", icon: List },
    { key: "indicadores", label: "Indicadores", href: "/app/abastecimento/indicadores", icon: BarChart3 },
  ] as const;
  return (
    <div className="mb-6 overflow-x-auto border-b border-ink-200">
      <nav className="-mb-px flex min-w-max gap-1">
        {items.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={cn(
              "flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              t.key === active ? "border-brand-600 text-ink-950" : "border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-800",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
