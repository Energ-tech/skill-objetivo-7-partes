import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Pencil, Plus, Power, Sparkles, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table } from "@/components/ui/table";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { checklistKindLabels, vehicleTypeLabels } from "@/lib/labels";
import { createDefaultTemplates, deleteTemplate, toggleTemplate } from "../actions";
import type { TemplateItem } from "../shared";

export const metadata: Metadata = { title: "Modelos de checklist" };

export default async function TemplatesPage() {
  const session = await requirePermission("checklists");
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("checklist_templates")
    .select("id, name, kind, vehicle_types, items, active, version, updated_at")
    .order("active", { ascending: false })
    .order("name");
  const canCreate = can(session, "checklists", "create");
  const canEdit = can(session, "checklists", "edit");
  const canDelete = can(session, "checklists", "delete");

  return (
    <>
      <PageHeader
        title="Modelos de checklist"
        description="Defina as seções e itens verificados pelos motoristas na saída e no retorno dos veículos."
        breadcrumbs={[{ label: "Checklists", href: "/app/checklists" }, { label: "Modelos" }]}
        actions={
          canCreate && (
            <ButtonLink href="/app/checklists/modelos/novo">
              <Plus /> Novo modelo
            </ButtonLink>
          )
        }
      />
      <Card>
        {!rows || rows.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Nenhum modelo de checklist cadastrado"
            description="Comece com os modelos padrão de saída e retorno (pneus, iluminação, freios, documentação, equipamentos obrigatórios e cabine) e ajuste conforme a sua operação."
            action={
              canCreate && (
                <div className="flex flex-wrap justify-center gap-2">
                  <ConfirmAction
                    action={createDefaultTemplates}
                    title="Criar modelos padrão?"
                    description="Serão criados os modelos “Checklist de saída” e “Checklist de retorno” com 29 itens cada. Você poderá editá-los depois."
                    confirmLabel="Criar modelos"
                    variant="primary"
                    size="md"
                    danger={false}
                  >
                    <Sparkles /> Criar modelos padrão
                  </ConfirmAction>
                  <ButtonLink href="/app/checklists/modelos/novo" variant="outline">
                    <Plus /> Criar do zero
                  </ButtonLink>
                </div>
              )
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Modelo</th>
                <th>Tipo</th>
                <th>Veículos</th>
                <th className="text-right">Itens</th>
                <th className="text-right">Versão</th>
                <th>Situação</th>
                <th>Atualizado</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const items = (t.items ?? []) as TemplateItem[];
                const crit = items.filter((i) => i.critical).length;
                const sections = new Set(items.map((i) => i.section)).size;
                return (
                  <tr key={t.id}>
                    <td>
                      {canEdit ? (
                        <Link href={`/app/checklists/modelos/${t.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {t.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-ink-900">{t.name}</span>
                      )}
                      <p className="text-xs text-ink-500">{sections} seção(ões)</p>
                    </td>
                    <td>{checklistKindLabels[t.kind]}</td>
                    <td className="max-w-56 text-xs text-ink-600">
                      {t.vehicle_types?.length ? t.vehicle_types.map((v: string) => vehicleTypeLabels[v] ?? v).join(", ") : "Todos"}
                    </td>
                    <td className="text-right tabular-nums">
                      {items.length}
                      {crit > 0 && <span className="ml-1 text-xs text-brand-700">({crit} críticos)</span>}
                    </td>
                    <td className="text-right tabular-nums">v{t.version}</td>
                    <td>{t.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}</td>
                    <td className="text-xs text-ink-500">{fmtDateTime(t.updated_at)}</td>
                    <td>
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <>
                            <ButtonLink href={`/app/checklists/modelos/${t.id}`} variant="ghost" size="sm" aria-label="Editar">
                              <Pencil /> Editar
                            </ButtonLink>
                            <ConfirmAction
                              action={toggleTemplate.bind(null, t.id, !t.active)}
                              title={t.active ? "Desativar modelo?" : "Ativar modelo?"}
                              description={t.active ? "O modelo deixa de aparecer para os motoristas. O histórico é mantido." : "O modelo volta a ficar disponível para preenchimento."}
                              confirmLabel={t.active ? "Desativar" : "Ativar"}
                              variant="ghost"
                              danger={false}
                            >
                              <Power /> {t.active ? "Desativar" : "Ativar"}
                            </ConfirmAction>
                          </>
                        )}
                        {canDelete && (
                          <ConfirmAction
                            action={deleteTemplate.bind(null, t.id)}
                            title="Excluir modelo?"
                            description="Os checklists já realizados com este modelo serão mantidos. Para apenas ocultar, prefira desativar."
                            confirmLabel="Excluir"
                            variant="ghost"
                          >
                            <Trash2 />
                          </ConfirmAction>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
