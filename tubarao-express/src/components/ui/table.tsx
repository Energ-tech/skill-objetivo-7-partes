import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/format";
import type { ComponentProps, ReactNode } from "react";

export function Table({ className, children, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("table-base", className)} {...props}>
        {children}
      </table>
    </div>
  );
}

/** Paginação baseada em searchParams (?page=). */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const q = sp.toString();
    return q ? `${basePath}?${q}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-4 border-t border-ink-100 px-4 py-3 text-xs text-ink-500">
      <span>
        {from}–{to} de {total}
      </span>
      <div className="flex items-center gap-1">
        <PageLink href={href(page - 1)} disabled={page <= 1} label="Anterior">
          <ChevronLeft className="size-4" />
        </PageLink>
        <span className="px-2 tabular-nums">
          {page} / {pages}
        </span>
        <PageLink href={href(page + 1)} disabled={page >= pages} label="Próxima">
          <ChevronRight className="size-4" />
        </PageLink>
      </div>
    </div>
  );
}

function PageLink({ href, disabled, children, label }: { href: string; disabled: boolean; children: ReactNode; label: string }) {
  if (disabled)
    return (
      <span className="flex size-8 items-center justify-center rounded-md text-ink-300" aria-disabled>
        {children}
      </span>
    );
  return (
    <Link href={href} aria-label={label} className="flex size-8 items-center justify-center rounded-md border border-ink-200 bg-white text-ink-700 hover:bg-ink-50">
      {children}
    </Link>
  );
}
