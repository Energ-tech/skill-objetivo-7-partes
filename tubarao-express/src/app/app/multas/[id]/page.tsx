import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Ban, CheckCircle2, Clock, Gavel, Pencil, RotateCcw, Trash2, UserCheck, UserX, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DetailList } from "@/components/ui/detail-list";
import { DialogForm } from "@/components/ui/dialog-form";
import { Input, Select } from "@/components/ui/form";
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDriverOptions } from "@/lib/options";
import { fmtDate, fmtDateTime, fmtMoney, formatPlate, todayISO } from "@/lib/format";
import { fineIndicationLabels, finePaymentLabels, fineSeverityLabels } from "@/lib/labels";
import { PAYMENT_METHODS, chargeLabels, diffDays } from "../constants";
import { changeFineStatus, deleteFine, indicateDriver, registerPayment } from "../actions";

export const metadata: Metadata = { title: "Multa" };

const FIELD_LABELS: Record<string, string> = {
  vehicle_id: "Veículo", plate: "Placa", driver_id: "Condutor", ait_number: "Nº do AIT", authority: "Órgão autuador",
  infraction_code: "Código da infração", description: "Descrição", location: "Local", city: "Cidade", state: "UF",
  infraction_at: "Data da infração", severity: "Gravidade", points: "Pontos", amount: "Valor", discount_amount: "Valor com desconto",
  due_date: "Vencimento", indication_deadline: "Prazo de indicação", payment_status: "Situação do pagamento",
  indication_status: "Indicação do condutor", paid_at: "Data do pagamento", paid_amount: "Valor pago", payment_method: "Forma de pagamento",
  responsible_charge: "Responsável pelo custo", notes: "Observações",
};

function plural(n: number) {
  return `${n} ${n === 1 ? "dia" : "dias"}`;
}

export default async function FineDetailPage({ params }: PageProps<"/app/multas/[id]">) {
  const session = await requirePermission("fines");
  const { id } = await params;
  const supabase = await createClient();
  const { data: f } = await supabase
    .from("fines")
    .select("*, vehicles(id, plate, brand, model), drivers(id, name)")
    .eq("id", id)
    .maybeSingle();
  if (!f) notFound();

  const canEdit = can(session, "fines", "edit");
  const drivers = canEdit ? await getDriverOptions() : [];
  const today = todayISO();
  const base = `/app/multas/${id}`;
  const vehicle = f.vehicles as { id: string; plate: string; brand: string; model: string } | null;
  const driver = f.drivers as { id: string; name: string } | null;
  const pending = f.payment_status === "pending";
  const open = pending || f.payment_status === "contested";
  const dueDays = f.due_date ? diffDays(today, f.due_date) : null;
  const indDays = f.indication_deadline ? diffDays(today, f.indication_deadline) : null;
  const discountSaving = f.payment_status === "paid" && f.paid_amount !== null && Number(f.paid_amount) < Number(f.amount)
    ? Number(f.amount) - Number(f.paid_amount)
    : 0;

  const alerts: { tone: "danger" | "warning"; icon: typeof Clock; text: string }[] = [];
  if (pending && dueDays !== null) {
    if (dueDays < 0) alerts.push({ tone: "danger", icon: AlertTriangle, text: `Multa vencida há ${plural(-dueDays)} (vencimento ${fmtDate(f.due_date)}).` });
    else if (dueDays === 0) alerts.push({ tone: "warning", icon: Clock, text: "A multa vence hoje." });
    else if (dueDays <= 7) alerts.push({ tone: "warning", icon: Clock, text: `A multa vence em ${plural(dueDays)} (${fmtDate(f.due_date)}).` });
  }
  if (f.indication_status === "pending" && f.payment_status !== "cancelled" && indDays !== null) {
    if (indDays < 0) alerts.push({ tone: "danger", icon: AlertTriangle, text: `Prazo para indicação do condutor encerrado há ${plural(-indDays)} (${fmtDate(f.indication_deadline)}).` });
    else if (indDays <= 5) alerts.push({ tone: "warning", icon: UserCheck, text: indDays === 0 ? "O prazo para indicar o condutor termina hoje." : `Faltam ${plural(indDays)} para indicar o condutor (prazo ${fmtDate(f.indication_deadline)}).` });
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Multas", href: "/app/multas" }, { label: `AIT ${f.ait_number}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>AIT {f.ait_number}</span>
            <span className="rounded-lg border-2 border-ink-900 bg-white px-2 py-0.5 font-mono text-base tracking-widest">{formatPlate(f.plate)}</span>
          </span>
        }
        description={`${f.authority} · ${fmtDateTime(f.infraction_at)}`}
        actions={
          <>
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {can(session, "fines", "delete") && (
              <ConfirmAction
                action={deleteFine.bind(null, id)}
                title="Excluir multa?"
                description="A multa, seus anexos vinculados e alertas deixarão de aparecer. Prefira “Cancelar multa” se o auto foi anulado pelo órgão."
                confirmLabel="Excluir"
                size="md"
              >
                <Trash2 /> Excluir
              </ConfirmAction>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge map={finePaymentLabels} value={f.payment_status} />
        <StatusBadge map={fineIndicationLabels} value={f.indication_status} />
        {f.severity && <Badge tone={f.severity === "gravissima" ? "danger" : f.severity === "grave" ? "warning" : "neutral"}>{fineSeverityLabels[f.severity]}</Badge>}
        {f.points !== null && <Badge dot={false}>{f.points} pontos</Badge>}
      </div>

      {alerts.length > 0 && (
        <div className="mb-6 space-y-2">
          {alerts.map((a) => (
            <div
              key={a.text}
              role="alert"
              className={
                a.tone === "danger"
                  ? "flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800"
                  : "flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
              }
            >
              <a.icon className="size-4 shrink-0" /> {a.text}
            </div>
          ))}
        </div>
      )}

      {canEdit && (
        <Card className="mb-6">
          <CardBody className="flex flex-wrap items-center gap-2 py-3">
            <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Ações</span>
            {open && (
              <DialogForm
                trigger={<><Wallet /> Registrar pagamento</>}
                title="Registrar pagamento"
                description="Depois de salvar, anexe o comprovante no bloco “Anexos” (categoria Comprovante)."
                action={registerPayment.bind(null, id)}
                size="sm"
                submitLabel="Registrar pagamento"
                defaults={{ paid_at: today, paid_amount: f.discount_amount ?? f.amount, payment_method: "Boleto" }}
              >
                <Input name="paid_at" label="Data do pagamento" type="date" required max={today} />
                <Input name="paid_amount" label="Valor pago (R$)" type="number" inputMode="decimal" step="0.01" min={0} required />
                <Select name="payment_method" label="Forma de pagamento" required options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} wrapperClassName="sm:col-span-2" />
              </DialogForm>
            )}
            {f.payment_status !== "cancelled" && f.indication_status !== "indicated" && (
              <DialogForm
                trigger={<><UserCheck /> Indicar condutor</>}
                title="Indicar condutor"
                description="Registre o motorista indicado ao órgão autuador como condutor infrator."
                action={indicateDriver.bind(null, id)}
                variant="outline"
                size="sm"
                dialogSize="md"
                submitLabel="Indicar"
                defaults={{ driver_id: driver?.id }}
              >
                <Select name="driver_id" label="Condutor" required options={drivers} placeholder="Selecione" wrapperClassName="sm:col-span-2" />
              </DialogForm>
            )}
            {(f.indication_status === "indicated" || f.indication_status === "pending") && f.payment_status !== "cancelled" && (
              <ConfirmAction
                action={changeFineStatus.bind(null, id, "reject_indication")}
                title="Marcar indicação como recusada?"
                description="Use quando o órgão autuador não aceitar a indicação do condutor."
                confirmLabel="Marcar recusada"
                variant="outline"
                danger={false}
              >
                <UserX /> Indicação recusada
              </ConfirmAction>
            )}
            {pending && (
              <ConfirmAction
                action={changeFineStatus.bind(null, id, "contest")}
                title="Marcar como em recurso?"
                description="A multa deixa de gerar alertas de vencimento enquanto o recurso estiver em análise."
                confirmLabel="Em recurso"
                variant="outline"
                danger={false}
              >
                <Gavel /> Em recurso
              </ConfirmAction>
            )}
            {open && (
              <ConfirmAction
                action={changeFineStatus.bind(null, id, "cancel")}
                title="Cancelar multa?"
                description="Use quando o auto for anulado ou o recurso for deferido. A multa sai dos valores em aberto."
                confirmLabel="Cancelar multa"
              >
                <Ban /> Cancelar multa
              </ConfirmAction>
            )}
            {!pending && (
              <ConfirmAction
                action={changeFineStatus.bind(null, id, "reopen")}
                title="Reabrir multa?"
                description={f.payment_status === "paid" ? "O pagamento registrado (data, valor e forma) será removido e a multa volta para Pendente." : "A multa volta para Pendente."}
                confirmLabel="Reabrir"
                variant="outline"
                danger={false}
              >
                <RotateCcw /> Reabrir
              </ConfirmAction>
            )}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Dados da infração" />
          <CardBody>
            <p className="mb-5 text-sm font-medium text-ink-900">{f.description}</p>
            <DetailList
              items={[
                {
                  label: "Veículo",
                  value: vehicle ? (
                    <Link href={`/app/veiculos/${vehicle.id}`} className="font-medium hover:text-brand-700">
                      {formatPlate(vehicle.plate)} · {vehicle.brand} {vehicle.model}
                    </Link>
                  ) : (
                    `${formatPlate(f.plate)} (não cadastrado)`
                  ),
                },
                {
                  label: "Condutor",
                  value: driver ? (
                    !can(session, "drivers") ? driver.name : <Link href={`/app/motoristas/${driver.id}`} className="font-medium hover:text-brand-700">
                      {driver.name}
                    </Link>
                  ) : (
                    "Não identificado"
                  ),
                },
                { label: "Órgão autuador", value: f.authority },
                { label: "Código da infração", value: f.infraction_code },
                { label: "Data e hora", value: fmtDateTime(f.infraction_at) },
                { label: "Gravidade", value: f.severity ? `${fineSeverityLabels[f.severity]} · ${f.points ?? 0} pontos` : null },
                { label: "Local", value: f.location },
                { label: "Cidade / UF", value: [f.city, f.state].filter(Boolean).join(" / ") || null },
                { label: "Prazo de indicação", value: fmtDate(f.indication_deadline) },
              ]}
            />
            {f.notes && <p className="mt-5 whitespace-pre-line rounded-lg bg-ink-50 p-3 text-sm text-ink-600">{f.notes}</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Valores" />
          <CardBody className="space-y-3 text-sm">
            <Row label="Valor da multa" value={fmtMoney(f.amount)} strong />
            {f.discount_amount && <Row label="Valor com desconto" value={fmtMoney(f.discount_amount)} />}
            <Row label="Vencimento" value={fmtDate(f.due_date)} />
            <Row label="Responsável pelo custo" value={chargeLabels[f.responsible_charge ?? "company"]} />
            {f.payment_status === "paid" && (
              <div className="space-y-3 border-t border-ink-100 pt-3">
                <p className="flex items-center gap-2 font-semibold text-emerald-700">
                  <CheckCircle2 className="size-4" /> Pagamento registrado
                </p>
                <Row label="Data" value={fmtDate(f.paid_at)} />
                <Row label="Valor pago" value={fmtMoney(f.paid_amount)} strong />
                <Row label="Forma" value={f.payment_method ?? "—"} />
                {discountSaving > 0 && <Row label="Economia com desconto" value={fmtMoney(discountSaving)} />}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Attachments
          companyId={session.company.id}
          entityType="fine"
          entityId={id}
          title="Anexos"
          description={
            f.payment_status === "paid"
              ? "Multa paga: os arquivos enviados agora são registrados como Comprovante (até 15 MB)."
              : "Notificação, auto de infração e boleto (até 15 MB)."
          }
          canUpload={canEdit || can(session, "fines", "create")}
          canDelete={can(session, "fines", "delete")}
          revalidate={base}
          category={f.payment_status === "paid" ? "Comprovante" : "Documento da multa"}
        />
        <AuditTrail table="fines" recordId={id} fieldLabels={FIELD_LABELS} />
      </div>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-ink-500">{label}</span>
      <span className={strong ? "font-semibold tabular-nums text-ink-900" : "tabular-nums text-ink-800"}>{value}</span>
    </div>
  );
}
