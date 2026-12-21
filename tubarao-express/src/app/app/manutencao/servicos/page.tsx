import type { Metadata } from "next";
import { BookOpen, Download, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DialogForm } from "@/components/ui/dialog-form";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Table } from "@/components/ui/table";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtKm, fmtMoney } from "@/lib/format";
import { maintenanceCategoryLabels, options } from "@/lib/labels";
import { InlineAction } from "../_components/inline-action";
import { DEFAULT_CATALOG } from "../constants";
import { CatalogFields } from "./catalog-fields";
import { deleteCatalogService, saveCatalogService, seedDefaultCatalog, setCatalogServiceActive } from "../actions";

export const metadata: Metadata = { title: "Catálogo de serviços" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export default async function CatalogPage({ searchParams }: PageProps<"/app/manutencao/servicos">) {
  const session = await requirePermission("maintenance");
  const sp = await searchParams;
  const q = str(sp.q);
  const category = str(sp.category);
  const supabase = await createClient();
  let query = supabase.from("service_catalog").select("*").order("active", { ascending: false }).order("name");
  if (q) query = query.ilike("name", `%${q.replace(/[%,()*]/g, "")}%`);
  if (category) query = query.eq("category", category);
  const [{ data: rows }, { count: total }, { data: plansUsage }] = await Promise.all([
    query,
    supabase.from("service_catalog").select("id", { count: "exact", head: true }),
    supabase.from("maintenance_plans").select("service_id").not("service_id", "is", null),
  ]);
  const usage = new Map<string, number>();
  for (const p of plansUsage ?? []) usage.set(p.service_id, (usage.get(p.service_id) ?? 0) + 1);
  const canCreate = can(session, "maintenance", "create");
  const canEdit = can(session, "maintenance", "edit");
  const canDelete = can(session, "maintenance", "delete");
  const hasFilters = !!(q || category);

  const newButton = (
    <DialogForm trigger={<><Plus /> Novo serviço</>} title="Novo serviço" action={saveCatalogService.bind(null, null)} defaults={{ category: "general", active: "true" }}>
      <CatalogFields />
    </DialogForm>
  );
  const seedButton = (
    <ConfirmAction
      action={seedDefaultCatalog}
      title="Carregar catálogo padrão?"
      description={
        <>
          Serão incluídos {DEFAULT_CATALOG.length} serviços comuns em frotas de caminhões (troca de óleo, filtros, freios, suspensão, alinhamento,
          revisão geral...) com intervalos sugeridos e sem custo estimado. Você pode ajustar ou excluir cada um depois. Serviços com o mesmo nome não são duplicados.
        </>
      }
      confirmLabel="Carregar"
      danger={false}
      variant="outline"
      size="md"
    >
      <Download /> Carregar catálogo padrão
    </ConfirmAction>
  );

  return (
    <>
      <PageHeader
        title="Catálogo de serviços"
        description="Serviços padronizados com intervalos e custos de referência, usados nos planos preventivos e nas ordens de serviço."
        breadcrumbs={[{ label: "Manutenção", href: "/app/manutencao" }, { label: "Catálogo de serviços" }]}
        actions={canCreate && (total ?? 0) > 0 && newButton}
      />
      <Card>
        {(total ?? 0) > 0 && (
          <FilterBar basePath="/app/manutencao/servicos" q={q} placeholder="Nome do serviço" hasFilters={hasFilters}>
            <FilterSelect name="category" value={category} placeholder="Todas as categorias" options={options(maintenanceCategoryLabels)} />
          </FilterBar>
        )}
        {!rows || rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={BookOpen} title="Nenhum serviço encontrado" description="Ajuste os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={BookOpen}
              title="Monte o catálogo de serviços"
              description="Carregue um catálogo padrão com os serviços mais comuns em frotas de caminhões ou cadastre os seus manualmente."
              action={
                canCreate && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {seedButton}
                    {newButton}
                  </div>
                )
              }
            />
          )
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Categoria</th>
                <th>Intervalo padrão</th>
                <th className="text-right">Custo estimado</th>
                <th className="text-right">Planos</th>
                <th>Situação</th>
                {(canEdit || canDelete) && <th className="text-right">Ações</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className={s.active ? "" : "opacity-60"}>
                  <td className="font-medium text-ink-900">{s.name}</td>
                  <td>{maintenanceCategoryLabels[s.category]}</td>
                  <td className="whitespace-nowrap">
                    {[s.default_interval_km ? fmtKm(s.default_interval_km) : null, s.default_interval_days ? `${s.default_interval_days} dias` : null]
                      .filter(Boolean)
                      .join(" ou ") || <span className="text-ink-400">—</span>}
                  </td>
                  <td className="text-right tabular-nums">{s.estimated_cost !== null ? fmtMoney(s.estimated_cost) : <span className="text-ink-400">—</span>}</td>
                  <td className="text-right tabular-nums">{usage.get(s.id) ?? 0}</td>
                  <td>{s.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}</td>
                  {(canEdit || canDelete) && (
                    <td className="text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <DialogForm
                            trigger="Editar"
                            title="Editar serviço"
                            action={saveCatalogService.bind(null, s.id)}
                            defaults={{
                              ...s,
                              default_interval_km: s.default_interval_km === null ? null : Number(s.default_interval_km),
                              estimated_cost: s.estimated_cost === null ? null : Number(s.estimated_cost),
                            }}
                            variant="ghost"
                            size="sm"
                          >
                            <CatalogFields />
                          </DialogForm>
                        )}
                        {canEdit && (
                          <InlineAction action={setCatalogServiceActive.bind(null, s.id, !s.active)} variant="ghost" size="sm">
                            {s.active ? "Desativar" : "Ativar"}
                          </InlineAction>
                        )}
                        {canDelete && (
                          <ConfirmAction
                            action={deleteCatalogService.bind(null, s.id)}
                            title="Excluir serviço do catálogo?"
                            description="Planos e OS que usam este serviço são mantidos, apenas perdem o vínculo com o catálogo."
                            confirmLabel="Excluir"
                            variant="ghost"
                          >
                            <Trash2 />
                            <span className="sr-only">Excluir</span>
                          </ConfirmAction>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
