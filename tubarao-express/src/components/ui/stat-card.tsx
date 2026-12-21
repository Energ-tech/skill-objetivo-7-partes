import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: "neutral" | "danger" | "warning" | "success";
  href?: string;
}) {
  const toneCls = {
    neutral: "bg-ink-100 text-ink-700",
    danger: "bg-brand-50 text-brand-700",
    warning: "bg-amber-50 text-amber-700",
    success: "bg-emerald-50 text-emerald-700",
  }[tone];
  const body = (
    <div className={cn("card group h-full p-4 transition-all", href && "hover:-translate-y-0.5 hover:border-ink-300 hover:shadow-md")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
        {Icon && (
          <span className={cn("flex size-8 items-center justify-center rounded-lg", toneCls)}>
            <Icon className="size-4" />
          </span>
        )}
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-ink-950 tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
