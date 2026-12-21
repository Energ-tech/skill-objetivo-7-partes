import type { Metadata } from "next";
import { History } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";

export const metadata: Metadata = { title: "Auditoria" };
const PAGE_SIZE = 30;

const TABLE_LABELS: Record<string, string> = {
  companies: "Empresa",
  branches: "Unidades",
  profiles: "Usuários",
  role_permissions: "Permissões",
  auth: "Acesso ao sistema",
  attachments: "Anexos",
  vehicles: "Veículos",
  vehicle_couplings: "Composições",
  vehicle_documents: "Documentos de veículos",
  odometer_readings: "Hodômetro",
  drivers: "Motoristas",
  tires: "Pneus",
  tire_movements: "Movimentações de pneus",
  tire_inspections: "Inspeções de pneus",
  fines: "Multas",
  service_catalog: "Catálogo de serviços",
  maintenance_plans: "Planos de manutenção",
  work_orders: "Ordens de serviço",
  work_order_services: "Serviços da OS",
  work_order_parts: "Peças da OS",
  checklist_templates: "Modelos de checklist",
  checklists: "Checklists",
  fuel_entries: "Abastecimentos",
  reports: "Relatórios",
};
const ACTION_LABELS: Record<string, [string, Tone]> = {
  INSERT: ["Inclusão", "success"],
  UPDATE: ["Alteração", "info"],
  DELETE: ["Exclusão", "danger"],
  LOGIN: ["Acesso", "neutral"],
  EXPORT: ["Exportação", "warning"],
  CUSTOM: ["Ação", "neutral"],
};
const HIDDEN = new Set(["updated_at", "created_at", "company_id", "id"]);
const tableLabel = (t: string) => TABLE_LABELS[t] ?? t;

function show(v: unknown) {
  if (v === null || v === undefined || v === "") return "vazio";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "object") return JSON.stringify(v).slice(0, 160);
  return String(v).slice(0, 160);
}
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

type Log = {
  id: number; user_name: string | null; table_name: string; record_id: string | null; action: string;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; changed_fields: string[] | null;
  description: string | null; created_at: string;
};

function summary(l: Log) {
  if (l.description) return l.description;
  const d = l.new_data ?? l.old_data ?? {};
  const name = (d.name ?? d.full_name ?? d.plate ?? d.serial_number ?? d.ait_number ?? d.title ?? (d.number ? `OS #${d.number}` : null)) as string | null;
  const what = name ? ` “${name}”` : "";
  if (l.action === "UPDATE") {
    const f = (l.changed_fields ?? []).filter((x) => !HIDDEN.has(x));
    return `${tableLabel(l.table_name)}${what}: ${f.length} campo(s) alterado(s)`;
  }
  return `${tableLabel(l.table_name)}${what}`;
}

export default async function AuditPage({ searchParams }: PageProps<"/app/configuracoes/auditoria">) {
  const session = await requirePermission("audit");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const user = typeof sp.usuario === "string" && /^[0-9a-f-]{36}$/i.test(sp.usuario) ? sp.usuario : "";
  const table = typeof sp.tabela === "string" && sp.tabela in TABLE_LABELS ? sp.tabela : "";
  const action = typeof sp.acao === "string" && sp.acao in ACTION_LABELS ? sp.acao : "";
  const de = isDate(sp.de) ? sp.de : "";
  const ate = isDate(sp.ate) ? sp.ate : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, user_name, table_name, record_id, action, old_data, new_data, changed_fields, description, created_at", { count: "exact" })
    .eq("company_id", session.company.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()]/g, "");
    query = query.or(`description.ilike.%${safe}%,user_name.ilike.%${safe}%`);
  }
  if (user) query = query.eq("user_id", user);
  if (table) query = query.eq("table_name", table);
  if (action) query = query.eq("action", action);
  if (de) query = query.gte("created_at", `${de}T00:00:00-03:00`);
  if (ate) query = query.lte("created_at", `${ate}T23:59:59.999-03:00`);

  const [{ data, count, error }, { data: users }] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name").order("full_name"),
  ]);
  if (error) console.error("audit", error);
  const rows = (data ?? []) as Log[];
  const hasFilters = !!(q || user || table || action || de || ate);

  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Registro automático de inclusões, alterações, exclusões, exportações e acessos — quem fez, o quê e quando."
        breadcrumbs={[{ label: "Configurações", href: "/app/configuracoes" }, { label: "Auditoria" }]}
      />
      <Card>
        <FilterBar basePath="/app/configuracoes/auditoria" q={q} placeholder="Buscar na descrição ou usuário" hasFilters={hasFilters}>
          <FilterSelect name="usuario" value={user} placeholder="Todos os usuários" options={(users ?? []).map((u) => ({ value: u.id, label: u.full_name }))} />
          <FilterSelect name="tabela" value={table} placeholder="Todos os módulos" options={Object.entries(TABLE_LABELS).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))} />
          <FilterSelect name="acao" value={action} placeholder="Todas as ações" options={Object.entries(ACTION_LABELS).map(([value, [label]]) => ({ value, label }))} />
          <input type="date" name="de" defaultValue={de} className="input w-auto" aria-label="De" title="De" />
          <input type="date" name="ate" defaultValue={ate} className="input w-auto" aria-label="Até" title="Até" />
        </FilterBar>
        {rows.length === 0 ? (
          <EmptyState icon={History} title={hasFilters ? "Nenhum registro encontrado" : "Nenhum registro de auditoria"} description={hasFilters ? "Ajuste os filtros para ver outros registros." : "As ações realizadas no sistema aparecerão aqui automaticamente."} />
        ) : (
          <>
            <ul className="divide-y divide-ink-100">
              {rows.map((l) => {
                const [label, tone] = ACTION_LABELS[l.action] ?? [l.action, "neutral" as Tone];
                const fields =
                  l.action === "UPDATE"
                    ? (l.changed_fields ?? []).filter((f) => !HIDDEN.has(f))
                    : Object.keys((l.action === "DELETE" ? l.old_data : l.new_data) ?? {}).filter((f) => !HIDDEN.has(f));
                const snapshot = (l.action === "DELETE" ? l.old_data : l.new_data) ?? {};
                const expandable = fields.length > 0;
                const head = (
                  <div className="grid gap-1 px-5 py-3 sm:grid-cols-[150px_180px_110px_1fr] sm:items-center sm:gap-3">
                    <span className="text-xs tabular-nums text-ink-500">{fmtDateTime(l.created_at)}</span>
                    <span className="truncate text-sm font-medium text-ink-900">{l.user_name ?? "Sistema"}</span>
                    <span><Badge tone={tone}>{label}</Badge></span>
                    <span className="flex min-w-0 items-center justify-between gap-2 text-sm text-ink-700">
                      <span className="min-w-0 truncate">{summary(l)}</span>
                      {expandable && <span className="shrink-0 text-xs text-brand-700 group-open:hidden">Detalhes</span>}
                    </span>
                  </div>
                );
                return (
                  <li key={l.id}>
                    {expandable ? (
                      <details className="group">
                        <summary className="cursor-pointer list-none hover:bg-ink-50 [&::-webkit-details-marker]:hidden">{head}</summary>
                        <div className="border-t border-ink-100 bg-ink-50/60 px-5 py-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                            {tableLabel(l.table_name)} · registro {l.record_id ?? "—"}
                          </p>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-left text-ink-500">
                                  <th className="py-1 pr-4 font-medium">Campo</th>
                                  {l.action === "UPDATE" ? (
                                    <>
                                      <th className="py-1 pr-4 font-medium">Antes</th>
                                      <th className="py-1 font-medium">Depois</th>
                                    </>
                                  ) : (
                                    <th className="py-1 font-medium">{l.action === "DELETE" ? "Valor excluído" : "Valor"}</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody>
                                {fields.slice(0, 40).map((f) => (
                                  <tr key={f} className="border-t border-ink-100 align-top">
                                    <td className="py-1.5 pr-4 font-mono text-ink-700">{f}</td>
                                    {l.action === "UPDATE" ? (
                                      <>
                                        <td className="py-1.5 pr-4 text-brand-800 line-through decoration-brand-300">{show(l.old_data?.[f])}</td>
                                        <td className="py-1.5 text-emerald-800">{show(l.new_data?.[f])}</td>
                                      </>
                                    ) : (
                                      <td className="py-1.5 text-ink-800">{show(snapshot[f])}</td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    ) : (
                      head
                    )}
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={count ?? 0}
              basePath="/app/configuracoes/auditoria"
              params={{ q, usuario: user, tabela: table, acao: action, de, ate }}
            />
          </>
        )}
      </Card>
    </>
  );
}
