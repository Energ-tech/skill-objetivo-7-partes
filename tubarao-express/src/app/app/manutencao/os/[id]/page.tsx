import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Ban, Check, CheckCircle2, ClipboardCheck, Package, PackageSearch, Pencil, Play, Plus, RotateCcw, Trash2, Undo2, Wrench,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DetailList } from "@/components/ui/detail-list";
import { DialogForm } from "@/components/ui/dialog-form";
import { Input, Textarea } from "@/components/ui/form";
import { Table } from "@/components/ui/table";
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate, todayISO } from "@/lib/format";
import {
  maintenanceCategoryLabels, vehicleStatusLabels, workOrderPriorityLabels, workOrderStatusLabels, workOrderTypeLabels,
} from "@/lib/labels";
import { InlineAction } from "../../_components/inline-action";
import { PartFields, ServiceFields } from "./item-fields";
import { WO_OPEN_STATUSES } from "../../constants";
import {
  cancelWorkOrder, completeWorkOrder, deleteWorkOrder, deleteWorkOrderPart, deleteWorkOrderService, reopenWorkOrder,
  resumeWorkOrder, saveWorkOrderPart, saveWorkOrderService, startWorkOrder, toggleWorkOrderServiceDone, updateOtherCost,
  waitPartsWorkOrder,
} from "../../actions";

export const metadata: Metadata = { title: "Ordem de serviço" };

const FIELD_LABELS: Record<string, string> = {
  status: "Status", priority: "Prioridade", type: "Tipo", problem_description: "Descrição do problema",
  requested_services: "Serviços solicitados", responsible_id: "Responsável", responsible_name: "Responsável (nome)",
  workshop: "Oficina", due_at: "Prazo", started_at: "Início", completed_at: "Conclusão", odometer_km: "Hodômetro",
  labor_cost: "Mão de obra", parts_cost: "Peças", other_cost: "Outros custos", total_cost: "Custo total",
  invoice_number: "Nota fiscal", solution_notes: "Notas da solução",
};

const SOURCE: Record<string, string> = { manual: "Abertura manual", checklist: "Checklist", plan: "Plano preventivo", tire: "Pneus" };

export default async function WorkOrderPage({ params }: PageProps<"/app/manutencao/os/[id]">) {
  const session = await requirePermission("maintenance");
  const { id } = await params;
  const supabase = await createClient();
  const { data: wo } = await supabase
    .from("work_orders")
    .select("*, vehicles(id, plate, brand, model, status, odometer_km), responsible:profiles!work_orders_responsible_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!wo) notFound();
  const v = wo.vehicles as unknown as { id: string; plate: string; brand: string; model: string; status: string; odometer_km: number };

  const [{ data: services }, { data: parts }, { data: catalog }, { data: plans }] = await Promise.all([
    supabase.from("work_order_services").select("*, maintenance_plans(name)").eq("work_order_id", id).order("description"),
    supabase.from("work_order_parts").select("*").eq("work_order_id", id).order("name"),
    supabase.from("service_catalog").select("id, name, category, estimated_cost").eq("active", true).order("name"),
    supabase.from("maintenance_plans").select("id, name").eq("vehicle_id", v.id).eq("active", true).order("name"),
  ]);

  const canEdit = can(session, "maintenance", "edit");
  const isOpen = (WO_OPEN_STATUSES as readonly string[]).includes(wo.status);
  const itemsEditable = canEdit && isOpen;
  const today = todayISO();
  const late = isOpen && wo.due_at && wo.due_at < today;
  const base = `/app/manutencao/os/${id}`;
  const responsible = (wo.responsible as unknown as { full_name: string } | null)?.full_name;
  const catalogItems = (catalog ?? []).map((c) => ({ ...c, estimated_cost: c.estimated_cost === null ? null : Number(c.estimated_cost) }));
  const planItems = plans ?? [];
  const servicesList = services ?? [];
  const partsList = parts ?? [];
  const doneCount = servicesList.filter((s) => s.done).length;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Manutenção", href: "/app/manutencao" }, { label: `OS #${wo.number}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>OS #{wo.number}</span>
            <StatusBadge map={workOrderStatusLabels} value={wo.status} />
            <StatusBadge map={workOrderPriorityLabels} value={wo.priority} />
            <Badge tone="neutral" dot={false}>
              {workOrderTypeLabels[wo.type]}
            </Badge>
            {late && <Badge tone="danger">Atrasada</Badge>}
          </span>
        }
        description={
          <span>
            <Link href={`/app/veiculos/${v.id}`} className="font-mono font-semibold text-ink-800 hover:text-brand-700">
              {formatPlate(v.plate)}
            </Link>{" "}
            · {v.brand} {v.model} · aberta em {fmtDateTime(wo.opened_at)}
          </span>
        }
        actions={
          <>
            {canEdit && wo.status === "open" && (
              <InlineAction action={startWorkOrder.bind(null, id)} variant="secondary">
                <Play /> Iniciar execução
              </InlineAction>
            )}
            {canEdit && (wo.status === "open" || wo.status === "in_progress") && (
              <InlineAction action={waitPartsWorkOrder.bind(null, id)}>
                <PackageSearch /> Aguardando peças
              </InlineAction>
            )}
            {canEdit && wo.status === "waiting_parts" && (
              <InlineAction action={resumeWorkOrder.bind(null, id)} variant="secondary">
                <Play /> Retomar
              </InlineAction>
            )}
            {canEdit && isOpen && (
              <DialogForm
                trigger={<><CheckCircle2 /> Concluir</>}
                title={`Concluir OS #${wo.number}`}
                description={
                  servicesList.length === 0
                    ? "Atenção: adicione ao menos um serviço executado antes de concluir."
                    : "O hodômetro é registrado no veículo e os planos preventivos vinculados são atualizados."
                }
                action={completeWorkOrder.bind(null, id)}
                submitLabel="Concluir OS"
                defaults={{ completed_at: today, odometer_km: Math.max(Number(v.odometer_km), Number(wo.odometer_km ?? 0)), invoice_number: wo.invoice_number }}
              >
                <Input name="completed_at" label="Data de conclusão" type="date" required max={today} />
                <Input
                  name="odometer_km"
                  label="Hodômetro na conclusão (km)"
                  type="number"
                  inputMode="decimal"
                  required
                  min={Number(wo.odometer_km ?? 0)}
                  hint={wo.odometer_km !== null ? `Na abertura: ${fmtKm(wo.odometer_km)}` : undefined}
                />
                <Input name="invoice_number" label="Nº da nota fiscal" />
                <Textarea name="solution_notes" label="Notas da solução" wrapperClassName="sm:col-span-2" placeholder="O que foi feito, causa do defeito, recomendações" />
              </DialogForm>
            )}
            {canEdit && isOpen && (
              <DialogForm
                trigger={<><Ban /> Cancelar OS</>}
                title={`Cancelar OS #${wo.number}`}
                description="O motivo fica registrado nas notas da OS."
                action={cancelWorkOrder.bind(null, id)}
                submitLabel="Cancelar OS"
                variant="danger"
                dialogSize="md"
              >
                <Textarea name="reason" label="Motivo do cancelamento" required wrapperClassName="sm:col-span-2" />
              </DialogForm>
            )}
            {canEdit && !isOpen && (
              <ConfirmAction
                action={reopenWorkOrder.bind(null, id)}
                title={`Reabrir OS #${wo.number}?`}
                description="A OS volta para Aberta e o veículo para Em manutenção. Planos preventivos já atualizados não são revertidos."
                confirmLabel="Reabrir"
                danger={false}
                variant="outline"
                size="md"
              >
                <RotateCcw /> Reabrir
              </ConfirmAction>
            )}
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {can(session, "maintenance", "delete") && (wo.status === "open" || wo.status === "cancelled") && (
              <ConfirmAction
                action={deleteWorkOrder.bind(null, id)}
                title={`Excluir OS #${wo.number}?`}
                description="Serviços, peças e custos desta OS serão excluídos. Esta ação não pode ser desfeita."
                confirmLabel="Excluir"
                size="md"
              >
                <Trash2 /> Excluir
              </ConfirmAction>
            )}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Dados da OS" />
          <CardBody className="space-y-5">
            <DetailList
              items={[
                {
                  label: "Veículo",
                  value: (
                    <span className="flex flex-wrap items-center gap-2">
                      <Link href={`/app/veiculos/${v.id}`} className="font-mono font-semibold hover:text-brand-700">
                        {formatPlate(v.plate)}
                      </Link>
                      <StatusBadge map={vehicleStatusLabels} value={v.status} />
                    </span>
                  ),
                },
                {
                  label: "Origem",
                  value:
                    wo.source === "checklist" && wo.checklist_id ? (
                      <Link href={`/app/checklists/${wo.checklist_id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                        <ClipboardCheck className="size-3.5" /> Checklist com avaria
                      </Link>
                    ) : (
                      SOURCE[wo.source] ?? wo.source
                    ),
                },
                { label: wo.status === "completed" ? "Hodômetro na conclusão" : "Hodômetro na abertura", value: fmtKm(wo.odometer_km) },
                { label: "Responsável", value: [responsible, wo.responsible_name].filter(Boolean).join(" · ") || null },
                { label: "Oficina", value: wo.workshop },
                { label: "Prazo previsto", value: wo.due_at ? <span className={late ? "font-semibold text-brand-700" : ""}>{fmtDate(wo.due_at)}</span> : null },
                { label: "Início da execução", value: wo.started_at ? fmtDateTime(wo.started_at) : null },
                { label: "Conclusão", value: wo.completed_at ? fmtDate(wo.completed_at) : null },
                { label: "Nota fiscal", value: wo.invoice_number },
              ]}
            />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Descrição do problema</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink-900">{wo.problem_description}</p>
            </div>
            {wo.requested_services && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Serviços solicitados</p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-900">{wo.requested_services}</p>
              </div>
            )}
            {wo.solution_notes && (
              <div className="rounded-lg bg-ink-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Notas da solução</p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-800">{wo.solution_notes}</p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Resumo de custos"
            actions={
              itemsEditable && (
                <DialogForm
                  trigger="Outros custos"
                  title="Outros custos"
                  description="Guincho, deslocamento, terceiros e demais despesas que não são serviço nem peça."
                  action={updateOtherCost.bind(null, id)}
                  defaults={{ other_cost: Number(wo.other_cost) }}
                  variant="outline"
                  size="sm"
                  dialogSize="md"
                >
                  <Input name="other_cost" label="Outros custos (R$)" type="number" inputMode="decimal" step="0.01" min={0} wrapperClassName="sm:col-span-2" />
                </DialogForm>
              )
            }
          />
          <CardBody className="space-y-3 text-sm">
            {[
              ["Mão de obra (serviços)", wo.labor_cost],
              ["Peças", wo.parts_cost],
              ["Outros custos", wo.other_cost],
            ].map(([l, val]) => (
              <div key={l as string} className="flex justify-between">
                <span className="text-ink-600">{l}</span>
                <span className="tabular-nums">{fmtMoney(val as number)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-ink-100 pt-3 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums text-brand-700">{fmtMoney(wo.total_cost)}</span>
            </div>
          </CardBody>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader
            title="Serviços executados"
            description={
              servicesList.length
                ? `${doneCount} de ${servicesList.length} concluído(s). O custo de mão de obra da OS é a soma dos serviços.`
                : "Lance os serviços com seus custos. É necessário ao menos um serviço para concluir a OS."
            }
            actions={
              itemsEditable && (
                <DialogForm
                  trigger={<><Plus /> Adicionar serviço</>}
                  title="Adicionar serviço"
                  action={saveWorkOrderService.bind(null, id, null)}
                  defaults={{ category: "general", cost: 0 }}
                  size="sm"
                >
                  <ServiceFields catalog={catalogItems} plans={planItems} />
                </DialogForm>
              )
            }
          />
          {servicesList.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-6 text-sm text-ink-500">
              <Wrench className="size-4" /> Nenhum serviço lançado.
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className="w-10">Feito</th>
                  <th>Serviço</th>
                  <th>Categoria</th>
                  <th>Plano preventivo</th>
                  <th className="text-right">Custo</th>
                  {itemsEditable && <th className="text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {servicesList.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {itemsEditable ? (
                        <InlineAction
                          action={toggleWorkOrderServiceDone.bind(null, id, s.id, !s.done)}
                          variant={s.done ? "secondary" : "outline"}
                          size="icon"
                          className="size-7"
                          title={s.done ? "Marcar como pendente" : "Marcar como feito"}
                        >
                          {s.done ? <Check /> : <span className="sr-only">Pendente</span>}
                        </InlineAction>
                      ) : s.done ? (
                        <Check className="size-4 text-emerald-600" />
                      ) : (
                        <span className="text-ink-400">—</span>
                      )}
                    </td>
                    <td className="font-medium text-ink-900">{s.description}</td>
                    <td>{maintenanceCategoryLabels[s.category]}</td>
                    <td>{(s.maintenance_plans as unknown as { name: string } | null)?.name ?? <span className="text-ink-400">—</span>}</td>
                    <td className="text-right tabular-nums">{fmtMoney(s.cost)}</td>
                    {itemsEditable && (
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <DialogForm
                            trigger="Editar"
                            title="Editar serviço"
                            action={saveWorkOrderService.bind(null, id, s.id)}
                            defaults={{ ...s, cost: Number(s.cost) }}
                            variant="ghost"
                            size="sm"
                          >
                            <ServiceFields catalog={catalogItems} plans={planItems} />
                          </DialogForm>
                          <ConfirmAction action={deleteWorkOrderService.bind(null, id, s.id)} title="Remover serviço?" confirmLabel="Remover" variant="ghost">
                            Remover
                          </ConfirmAction>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader
            title="Peças utilizadas"
            description="O custo de peças da OS é recalculado automaticamente."
            actions={
              itemsEditable && (
                <DialogForm
                  trigger={<><Plus /> Adicionar peça</>}
                  title="Adicionar peça"
                  action={saveWorkOrderPart.bind(null, id, null)}
                  defaults={{ quantity: 1 }}
                  size="sm"
                >
                  <PartFields />
                </DialogForm>
              )
            }
          />
          {partsList.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-6 text-sm text-ink-500">
              <Package className="size-4" /> Nenhuma peça lançada.
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Peça</th>
                  <th>Código</th>
                  <th className="text-right">Qtd.</th>
                  <th className="text-right">Valor unitário</th>
                  <th className="text-right">Total</th>
                  {itemsEditable && <th className="text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {partsList.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium text-ink-900">{p.name}</td>
                    <td>{p.part_number ?? <span className="text-ink-400">—</span>}</td>
                    <td className="text-right tabular-nums">{fmtNumber(p.quantity, Number(p.quantity) % 1 ? 2 : 0)}</td>
                    <td className="text-right tabular-nums">{fmtMoney(p.unit_cost)}</td>
                    <td className="text-right tabular-nums font-medium">{fmtMoney(p.total)}</td>
                    {itemsEditable && (
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <DialogForm
                            trigger="Editar"
                            title="Editar peça"
                            action={saveWorkOrderPart.bind(null, id, p.id)}
                            defaults={{ ...p, quantity: Number(p.quantity), unit_cost: Number(p.unit_cost) }}
                            variant="ghost"
                            size="sm"
                          >
                            <PartFields />
                          </DialogForm>
                          <ConfirmAction action={deleteWorkOrderPart.bind(null, id, p.id)} title="Remover peça?" confirmLabel="Remover" variant="ghost">
                            Remover
                          </ConfirmAction>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="text-right text-xs font-semibold uppercase text-ink-500">
                    Total em peças
                  </td>
                  <td className="text-right font-semibold tabular-nums">{fmtMoney(wo.parts_cost)}</td>
                  {itemsEditable && <td />}
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>

        {!isOpen && canEdit && (
          <p className="flex items-center gap-2 text-xs text-ink-500 xl:col-span-3">
            <Undo2 className="size-3.5" /> Para alterar serviços, peças ou custos, reabra a OS.
          </p>
        )}

        <div className="xl:col-span-3">
          <Attachments
            companyId={session.company.id}
            entityType="work_order"
            entityId={id}
            title="Notas fiscais, orçamentos e fotos"
            canUpload={canEdit || can(session, "maintenance", "create")}
            canDelete={can(session, "maintenance", "delete")}
            revalidate={base}
          />
        </div>
        <div className="xl:col-span-3">
          <AuditTrail table="work_orders" recordId={id} fieldLabels={FIELD_LABELS} />
        </div>
      </div>
    </>
  );
}
