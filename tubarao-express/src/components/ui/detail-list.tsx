import type { ReactNode } from "react";

export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">{i.label}</dt>
          <dd className="mt-0.5 break-words text-sm text-ink-900">{i.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
