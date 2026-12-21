import type { Metadata } from "next";
import Link from "next/link";
import { AlertOctagon, AlertTriangle, BellOff, CheckCircle2, ChevronRight, Info } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Tabs } from "@/components/ui/tabs";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MODULES } from "@/lib/modules";
import { addDaysISO, cn, fmtDateTime, todayISO } from "@/lib/format";
import { MarkAllReadButton, MarkReadButton, RefreshAlertsButton } from "./alert-buttons";

export const metadata: Metadata = { title: "Alertas" };

const SEVERITIES = [
  { key: "critical", label: "Críticos", single: "Crítico", icon: AlertOctagon, tone: "danger" as const, cls: "text-brand-600 bg-brand-50" },
  { key: "warning", label: "Atenção", single: "Atenção", icon: AlertTriangle, tone: "warning" as const, cls: "text-amber-600 bg-amber-50" },
  { key: "info", label: "Informativos", single: "Informativo", icon: Info, tone: "info" as const, cls: "text-sky-600 bg-sky-50" },
];
const moduleLabel = (m: string) => MODULES.find((x) => x.key === m)?.label ?? m;

type Row = { id: string; module: string; severity: string; title: string; body: string | null; link: string | null; read_at: string | null; resolved_at: string | null; created_at: string };

export default async function AlertsPage({ searchParams }: PageProps<"/app/alertas">) {
  await requireSession();
  const sp = await searchParams;
  const tab = sp.tab === "resolvidos" ? "resolvidos" : "abertos";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const mod = typeof sp.modulo === "string" && MODULES.some((m) => m.key === sp.modulo) ? sp.modulo : "";
  const sev = typeof sp.severidade === "string" && SEVERITIES.some((s) => s.key === sp.severidade) ? sp.severidade : "";

  const supabase = await createClient();
  let query = supabase.from("notifications").select("id, module, severity, title, body, link, read_at, resolved_at, created_at");
  if (tab === "abertos") query = query.is("resolved_at", null).order("created_at", { ascending: false }).limit(300);
  else
    query = query
      .not("resolved_at", "is", null)
      .gte("resolved_at", `${addDaysISO(todayISO(), -30)}T00:00:00-03:00`)
      .order("resolved_at", { ascending: false })
      .limit(100);
  if (mod) query = query.eq("module", mod);
  if (sev) query = query.eq("severity", sev);
  if (q) query = query.ilike("title", `%${q.replace(/[%_,()]/g, "")}%`);

  const [{ data }, { count: openCount }, { count: unread }] = await Promise.all([
    query,
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("resolved_at", null),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("resolved_at", null).is("read_at", null),
  ]);
  const rows = (data ?? []) as Row[];
  const hasFilters = !!(q || mod || sev);

  return (
    <>
      <PageHeader
        title="Alertas"
        description="Vencimentos de multas, documentos e CNH, preventivas, pneus e divergências de abastecimento — atualizados automaticamente."
        breadcrumbs={[{ label: "Início", href: "/app" }, { label: "Alertas" }]}
        actions={
          <>
            <RefreshAlertsButton />
            {tab === "abertos" && <MarkAllReadButton disabled={!unread} />}
          </>
        }
      />
      <Tabs
        basePath="/app/alertas"
        active={tab}
        tabs={[
          { key: "abertos", label: "Em aberto", count: openCount ?? 0 },
          { key: "resolvidos", label: "Resolvidos (30 dias)" },
        ]}
      />
      <Card className="mb-6">
        <FilterBar basePath="/app/alertas" q={q} placeholder="Buscar pelo título (placa, nome...)" hasFilters={hasFilters}>
          {tab === "resolvidos" && <input type="hidden" name="tab" value="resolvidos" />}
          <FilterSelect name="modulo" value={mod} placeholder="Todos os módulos" options={MODULES.filter((m) => !["dashboard", "reports", "users", "settings", "audit"].includes(m.key)).map((m) => ({ value: m.key, label: m.label }))} />
          <FilterSelect name="severidade" value={sev} placeholder="Todas as severidades" options={SEVERITIES.map((s) => ({ value: s.key, label: s.single }))} />
        </FilterBar>
        {rows.length === 0 && (
          hasFilters ? (
            <EmptyState icon={BellOff} title="Nenhum alerta encontrado" description="Ajuste os filtros para ver outros alertas." />
          ) : tab === "abertos" ? (
            <EmptyState icon={CheckCircle2} title="Tudo em dia" description="Não há alertas em aberto. Os alertas são gerados automaticamente a partir dos vencimentos e indicadores da frota." />
          ) : (
            <EmptyState icon={BellOff} title="Nenhum alerta resolvido recentemente" description="Alertas aparecem aqui quando a condição que os gerou deixa de existir (ex.: multa paga)." />
          )
        )}
      </Card>

      {tab === "abertos" ? (
        <div className="space-y-6">
          {SEVERITIES.map((s) => {
            const group = rows.filter((r) => r.severity === s.key);
            if (group.length === 0) return null;
            return (
              <Card key={s.key}>
                <CardHeader
                  title={
                    <span className="flex items-center gap-2">
                      <span className={cn("flex size-7 items-center justify-center rounded-lg", s.cls)}>
                        <s.icon className="size-4" />
                      </span>
                      {s.label} <span className="text-sm font-normal text-ink-500">({group.length})</span>
                    </span>
                  }
                />
                <AlertList rows={group} />
              </Card>
            );
          })}
        </div>
      ) : (
        rows.length > 0 && (
          <Card>
            <AlertList rows={rows} resolved />
          </Card>
        )
      )}
    </>
  );
}

function AlertList({ rows, resolved }: { rows: Row[]; resolved?: boolean }) {
  return (
    <ul className="divide-y divide-ink-100">
      {rows.map((r) => {
        const sev = SEVERITIES.find((s) => s.key === r.severity) ?? SEVERITIES[2];
        const unread = !resolved && !r.read_at;
        return (
          <li key={r.id} className={cn("flex flex-wrap items-start gap-3 px-5 py-3.5 sm:flex-nowrap", unread && "bg-brand-50/30")}>
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", unread ? "bg-brand-600" : "bg-transparent")} aria-label={unread ? "Não lido" : undefined} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {r.link ? (
                  <Link href={r.link} className={cn("text-sm text-ink-900 hover:text-brand-700", unread ? "font-semibold" : "font-medium")}>
                    {r.title}
                  </Link>
                ) : (
                  <span className={cn("text-sm text-ink-900", unread ? "font-semibold" : "font-medium")}>{r.title}</span>
                )}
                <Badge tone={sev.tone}>{sev.single}</Badge>
                <Badge tone="neutral" dot={false}>{moduleLabel(r.module)}</Badge>
              </div>
              {r.body && <p className="mt-0.5 text-xs text-ink-600">{r.body}</p>}
              <p className="mt-0.5 text-[11px] text-ink-400">
                {resolved ? `Resolvido em ${fmtDateTime(r.resolved_at)} · gerado em ${fmtDateTime(r.created_at)}` : `Gerado em ${fmtDateTime(r.created_at)}`}
                {r.read_at && !resolved && ` · lido em ${fmtDateTime(r.read_at)}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {unread && <MarkReadButton id={r.id} />}
              {r.link && (
                <Link href={r.link} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
                  Abrir <ChevronRight className="size-3.5" />
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
