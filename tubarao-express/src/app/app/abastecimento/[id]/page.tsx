import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DetailList } from "@/components/ui/detail-list";
import { DialogForm } from "@/components/ui/dialog-form";
import { Textarea } from "@/components/ui/form";
import { StatCard } from "@/components/ui/stat-card";
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate } from "@/lib/format";
import { fuelFlagLabels, fuelTypeLabels } from "@/lib/labels";
import { deleteFuelEntry, reviewFuelEntry } from "../actions";
import { flagHelp } from "../flags";

export const metadata: Metadata = { title: "Abastecimento" };

const FIELD_LABELS: Record<string, string> = {
  vehicle_id: "Veículo", driver_id: "Motorista", fueled_at: "Data", odometer_km: "Hodômetro", liters: "Litros",
  price_per_liter: "Preço/L", total_amount: "Total", fuel_type: "Combustível", station: "Posto", city: "Cidade",
  full_tank: "Tanque cheio", invoice_number: "Nº nota", reviewed: "Revisado", notes: "Observações", flags: "Divergências",
  distance_km: "Distância", km_per_liter: "km/L", cost_per_km: "Custo/km",
};

export default async function FuelDetailPage({ params }: PageProps<"/app/abastecimento/[id]">) {
  const session = await requirePermission("fuel");
  const { id } = await params;
  const supabase = await createClient();
  const { data: f } = await supabase
    .from("fuel_entries")
    .select("*, vehicles(id, plate, brand, model, expected_km_per_l, tank_capacity_l), drivers(id, name)")
    .eq("id", id)
    .maybeSingle();
  if (!f) notFound();

  const v = f.vehicles as unknown as { id: string; plate: string; brand: string; model: string; expected_km_per_l: number | null; tank_capacity_l: number | null };
  const drv = f.drivers as unknown as { id: string; name: string } | null;
  const flags = (f.flags ?? []) as string[];
  const canEdit = can(session, "fuel", "edit");
  const base = `/app/abastecimento/${id}`;

  const { data: prev } = await supabase
    .from("fuel_entries")
    .select("id, fueled_at, odometer_km")
    .eq("vehicle_id", f.vehicle_id)
    .lt("fueled_at", f.fueled_at)
    .neq("id", id)
    .order("fueled_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const expected = v?.expected_km_per_l ? Number(v.expected_km_per_l) : null;
  const kml = f.km_per_liter ? Number(f.km_per_liter) : null;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Abastecimento", href: "/app/abastecimento" }, { label: fmtDateTime(f.fueled_at) }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Link href={`/app/veiculos/${v.id}`} className="rounded-lg border-2 border-ink-900 bg-white px-2.5 py-0.5 font-mono text-xl tracking-widest hover:border-brand-600">
              {formatPlate(v.plate)}
            </Link>
            <span>Abastecimento</span>
            {flags.length === 0 ? (
              <Badge tone="success">Sem divergências</Badge>
            ) : f.reviewed ? (
              <Badge tone="neutral">Revisado</Badge>
            ) : (
              <Badge tone="warning">Pendente de revisão</Badge>
            )}
          </span>
        }
        description={`${v.brand} ${v.model} · ${fmtDateTime(f.fueled_at)}${drv ? ` · ${drv.name}` : ""}`}
        actions={
          <>
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {can(session, "fuel", "delete") && (
              <ConfirmAction
                action={deleteFuelEntry.bind(null, id)}
                title="Excluir abastecimento?"
                description="O lançamento será removido e o consumo do abastecimento seguinte deste veículo será recalculado. Esta ação não pode ser desfeita."
                confirmLabel="Excluir"
                size="md"
              >
                <Trash2 /> Excluir
              </ConfirmAction>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total pago" value={fmtMoney(f.total_amount)} hint={`${fmtNumber(f.liters, 2)} L × ${fmtMoney(f.price_per_liter)}`} />
        <StatCard label="Distância percorrida" value={f.distance_km ? fmtKm(f.distance_km) : "—"} hint={prev ? `Desde ${fmtKm(prev.odometer_km)}` : "Primeiro lançamento do veículo"} />
        <StatCard
          label="Consumo"
          value={kml ? `${fmtNumber(kml, 2)} km/L` : "—"}
          hint={expected ? `Esperado: ${fmtNumber(expected, 2)} km/L` : "Consumo esperado não cadastrado"}
          tone={flags.includes("consumo_abaixo_padrao") ? "danger" : "neutral"}
        />
        <StatCard label="Custo por km" value={f.cost_per_km ? fmtMoney(f.cost_per_km) : "—"} hint={f.cost_per_km ? `${fmtNumber(Number(f.cost_per_km), 4)} R$/km` : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Dados do abastecimento" />
            <CardBody>
              <DetailList
                items={[
                  { label: "Veículo", value: <Link href={`/app/veiculos/${v.id}`} className="hover:text-brand-700">{formatPlate(v.plate)} · {v.brand} {v.model}</Link> },
                  { label: "Motorista", value: drv ? (can(session, "drivers") ? <Link href={`/app/motoristas/${drv.id}`} className="hover:text-brand-700">{drv.name}</Link> : drv.name) : null },
                  { label: "Data e hora", value: fmtDateTime(f.fueled_at) },
                  { label: "Hodômetro", value: <strong>{fmtKm(f.odometer_km)}</strong> },
                  { label: "Hodômetro anterior", value: prev ? <Link href={`/app/abastecimento/${prev.id}`} className="hover:text-brand-700">{fmtKm(prev.odometer_km)} em {fmtDateTime(prev.fueled_at)}</Link> : "—" },
                  { label: "Combustível", value: fuelTypeLabels[f.fuel_type] ?? f.fuel_type },
                  { label: "Litros", value: `${fmtNumber(f.liters, 3)} L${f.full_tank ? " · tanque cheio" : " · parcial"}` },
                  { label: "Preço por litro", value: fmtMoney(f.price_per_liter) },
                  { label: "Valor total", value: fmtMoney(f.total_amount) },
                  { label: "Posto", value: f.station },
                  { label: "Cidade", value: f.city },
                  { label: "Nº nota / cupom", value: f.invoice_number },
                ]}
              />
              {f.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-ink-50 p-3 text-sm text-ink-600">{f.notes}</p>}
            </CardBody>
          </Card>
          <Attachments
            companyId={session.company.id}
            entityType="fuel_entry"
            entityId={id}
            title="Comprovantes"
            description="Foto do cupom fiscal, nota ou recibo do posto (PDF ou imagem até 15 MB)."
            canUpload={can(session, "fuel", "create") || canEdit}
            canDelete={can(session, "fuel", "delete")}
            revalidate={base}
            category="Comprovante"
          />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Divergências"
              description={flags.length ? "Calculadas automaticamente ao salvar o lançamento." : undefined}
            />
            {flags.length === 0 ? (
              <CardBody className="flex items-center gap-3 text-sm text-emerald-700">
                <CheckCircle2 className="size-5" /> Nenhuma divergência encontrada neste abastecimento.
              </CardBody>
            ) : (
              <>
                <ul className="divide-y divide-ink-100">
                  {flags.map((fl) => (
                    <li key={fl} className="flex gap-3 px-5 py-3">
                      <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${f.reviewed ? "text-ink-400" : "text-amber-600"}`} />
                      <div>
                        <p className="text-sm font-medium text-ink-900">{fuelFlagLabels[fl] ?? fl}</p>
                        {flagHelp[fl] && <p className="mt-0.5 text-xs text-ink-500">{flagHelp[fl]}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-ink-100 px-5 py-4">
                  {f.reviewed ? (
                    <p className="flex items-center gap-2 text-sm text-emerald-700">
                      <ShieldCheck className="size-4" /> Divergências revisadas. O alerta foi encerrado.
                    </p>
                  ) : canEdit ? (
                    <DialogForm
                      trigger={<><ShieldCheck /> Marcar como revisado</>}
                      title="Marcar abastecimento como revisado"
                      description="Registre a conclusão da verificação. O alerta da central de notificações será resolvido."
                      action={reviewFuelEntry.bind(null, id)}
                      submitLabel="Confirmar revisão"
                      dialogSize="md"
                      className="w-full"
                    >
                      <Textarea
                        name="review_note"
                        label="Observação da revisão"
                        placeholder="Ex.: hodômetro digitado errado pelo motorista; conferido com o cupom."
                        wrapperClassName="sm:col-span-2"
                        maxLength={1000}
                      />
                    </DialogForm>
                  ) : (
                    <p className="text-xs text-ink-500">Aguardando revisão do gestor da frota.</p>
                  )}
                </div>
              </>
            )}
          </Card>
          <AuditTrail table="fuel_entries" recordId={id} fieldLabels={FIELD_LABELS} />
        </div>
      </div>
    </>
  );
}
