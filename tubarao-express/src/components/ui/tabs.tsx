import Link from "next/link";
import { cn } from "@/lib/format";

/** Abas baseadas em searchParams (?tab=). */
export function Tabs({ basePath, active, tabs }: { basePath: string; active: string; tabs: { key: string; label: string; count?: number }[] }) {
  return (
    <div className="mb-6 overflow-x-auto border-b border-ink-200">
      <nav className="-mb-px flex min-w-max gap-1">
        {tabs.map((t) => {
          const isActive = t.key === active;
          return (
            <Link
              key={t.key}
              href={t.key === tabs[0].key ? basePath : `${basePath}?tab=${t.key}`}
              scroll={false}
              className={cn(
                "flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                isActive ? "border-brand-600 text-ink-950" : "border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-800",
              )}
            >
              {t.label}
              {t.count !== undefined && (
                <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", isActive ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-600")}>
                  {t.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
