import { cn } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import type { ReactNode } from "react";

const tones: Record<Tone, string> = {
  neutral: "bg-ink-100 text-ink-700 ring-ink-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-brand-50 text-brand-700 ring-brand-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  brand: "bg-ink-900 text-white ring-ink-900",
};
const dots: Record<Tone, string> = {
  neutral: "bg-ink-400",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-brand-600",
  info: "bg-sky-500",
  brand: "bg-brand-500",
};

export function Badge({ tone = "neutral", children, dot = true, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap", tones[tone], className)}>
      {dot && <span className={cn("size-1.5 rounded-full", dots[tone])} />}
      {children}
    </span>
  );
}

/** Badge a partir de um mapa de rótulos [texto, tom]. */
export function StatusBadge({ map, value }: { map: Record<string, [string, Tone]>; value: string | null | undefined }) {
  if (!value) return <span className="text-ink-400">—</span>;
  const [label, tone] = map[value] ?? [value, "neutral" as Tone];
  return <Badge tone={tone}>{label}</Badge>;
}
