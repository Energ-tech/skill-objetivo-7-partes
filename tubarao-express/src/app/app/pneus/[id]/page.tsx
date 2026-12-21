import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowLeftRight, CircleDot, ClipboardCheck, Hammer, LogIn, LogOut, Pencil, Recycle, Trash2, Undo2, Wrench, Ban,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DetailList } from "@/components/ui/detail-list";
import { DialogForm } from "@/components/ui/dialog-form";
import { Input, Textarea } from "@/components/ui/form";
import { Tabs } from "@/components/ui/tabs";
import { Table } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate } from "@/lib/format";
import { tireStatusLabels } from "@/lib/labels";
import {
  addInspection, deleteTire, discardTire, installTire, removeTire, returnFromRepair, returnFromRetread, rotateTire, sendTireToService,
} from "../actions";
import { InspectionFields, RemoveDestinationFields, VehiclePositionFields, type VehicleSlot } from "../tire-fields";
import { TreadBar, VehiclePos, fmtCpk, type TireStat } from "../tire-ui";
import { MovementTable, userNames } from "../movement-table";

export const metadata: Metadata = { title: "Pneu" };

const FIELD_LABELS: Record<string, string> = {
  serial_number: "Nº de série", fire_number: "Nº de fogo", brand: "Marca", model: "Modelo", size: "Medida", dot: "DOT",
  purchase_date: "Data de aquisição", purchase_value: "Valor de aquisição", supplier: "Fornecedor",
  initial_tread_mm: "Sulco inicial", min_tread_mm: "Sulco mínimo", current_tread_mm: "Sulco atual",
  recommended_pressure_psi: "Pressão recomendada", status: "Status", vehicle_id: "Veículo", position: "Posição",
  installed_odometer: "Hodômetro na instalação", km_initial: "Km inicial", km_accumulated: "Km acumulado",
  retread_count: "Recapagens", max_retreads: "Máx. recapagens", expected_life_km: "Vida útil esperada",
  discarded_at: "Descartado em", discard_reason: "Motivo do descarte", notes: "Observações", branch_id: "Unidade",
};

export default async function TireDetailPage({ params, searchParams }: PageProps<"/app/pneus/[id]">) {
  const session = await requirePermission("tires");
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "movimentacoes";
  const supabase = await createClient();

  const [{ data: t }, { data: stat }] = await Promise.all([
    supabase.from("tires").select("*, branches(name)").eq("id", id).maybeSingle(),
    supabase.from("tire_stats").select("*").eq("id", id).maybeSingle(),
  ]);
  if (!t || !stat) notFound();
  const s = stat as TireStat;

  const [{ count: movCount }, { count: inspCount }] = await Promise.all([
    supabase.from("tire_movements").select("id", { count: "exact", head: true }).eq("tire_id", id),
    supabase.from("tire_inspections").select("id", { count: "exact", head: true }).eq("tire_id", id),
  ]);

  const canEdit = can(session, "tires", "edit");
  const canInspect = can(session, "tires", "create") || canEdit;
  const base = `/app/pneus/${id}`;
  const status: string = t.status;
  const retreadsLeft = t.retread_count < t.max_retreads;

  // Veículos com posições livres (instalação / rodízio)
  let slots: VehicleSlot[] = [];
  let currentVehicleKm: number | null = null;
  if (canEdit && (status === "stock" || status === "installed")) {
    const [{ data: vs }, { data: occ }] = await Promise.all([
      supabase.from("vehicles").select("id, plate, brand, model, odometer_km, tire_positions").in("status", ["active", "maintenance"]).order("plate"),
      supabase.from("tires").select("vehicle_id, position").eq("status", "installed"),
    ]);
    const taken = new Set((occ ?? []).map((o) => `${o.vehicle_id}|${o.position}`));
    slots = (vs ?? [])
      .map((v) => ({
        id: v.id,
        label: `${formatPlate(v.plate)} · ${v.brand} ${v.model}`,
        km: Number(v.odometer_km),
        free: (v.tire_positions ?? []).filter((p: string) => !taken.has(`${v.id}|${p}`)),
      }))
      .filter((v) => v.free.length > 0);
    if (t.vehicle_id) {
      const own = (vs ?? []).find((v) => v.id === t.vehicle_id);
      currentVehicleKm = own ? Number(own.odometer_km) : null;
    }
  }

  const tabs = [
    { key: "movimentacoes", label: "Movimentações", count: movCount ?? 0 },
    { key: "inspecoes", label: "Inspeções", count: inspCount ?? 0 },
    { key: "anexos", label: "Anexos" },
    { key: "historico", label: "Histórico" },
  ];
  const branchName = (t.branches as unknown as { name: string } | null)?.name;
  const vehiclePlate = s.vehicle_plate;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Pneus", href: "/app/pneus" }, { label: t.serial_number }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <CircleDot className="size-7 text-brand-600" />
            <span>Pneu {t.serial_number}</span>
            <StatusBadge map={tireStatusLabels} value={status} />
          </span>
        }
        description={`${t.brand}${t.model ? ` ${t.model}` : ""} · ${t.size}${t.fire_number ? ` · Nº de fogo ${t.fire_number}` : ""}${branchName ? ` · ${branchName}` : ""}`}
        actions={
          <>
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {can(session, "tires", "delete") && status !== "installed" && (
              <ConfirmAction
                action={deleteTire.bind(null, id)}
                title="Excluir pneu?"
                description="Todas as movimentações e inspeções deste pneu também serão excluídas. Para manter o histórico, prefira registrar o descarte."
                confirmLabel="Excluir"
                size="md"
              >
                <Trash2 /> Excluir
              </ConfirmAction>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Km total" value={fmtKm(s.km_total)} hint={Number(t.km_initial) > 0 ? `Inclui ${fmtKm(t.km_initial)} anteriores` : undefined} />
        <StatCard label="CPK" value={fmtCpk(s.cpk)} hint="Custo por km rodado" />
        <StatCard
          label="Custo total"
          value={fmtMoney(s.total_cost)}
          hint={`Aquisição ${fmtMoney(s.purchase_value)} + serviços ${fmtMoney(s.services_cost)}`}
        />
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Vida restante</p>
          <p className="mt-2 font-display text-2xl font-bold text-ink-950 tabular-nums">{s.tread_life_pct === null ? "—" : `${s.tread_life_pct}%`}</p>
          <div className="mt-1">
            <TreadBar pct={s.tread_life_pct} tread={s.current_tread_mm} nearLimit={s.near_limit} />
          </div>
        </div>
        <StatCard
          label="Recapagens"
          value={`${t.retread_count}/${t.max_retreads}`}
          tone={retreadsLeft ? "neutral" : "warning"}
          hint={retreadsLeft ? `${t.max_retreads - t.retread_count} restante(s)` : "Limite atingido"}
        />
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Posição atual</p>
          <div className="mt-3">
            {status === "installed" ? (
              <VehiclePos id={t.vehicle_id} plate={vehiclePlate} position={t.position} />
            ) : (
              <span className="text-sm text-ink-600">{tireStatusLabels[status]?.[0] ?? status}</span>
            )}
          </div>
          {status === "installed" && t.installed_odometer !== null && (
            <p className="mt-1 text-xs text-ink-500">Instalado a {fmtKm(t.installed_odometer)}</p>
          )}
        </div>
      </div>

      {(s.near_limit || s.irregular_wear) && status !== "discarded" && (
        <div className="mb-6 flex flex-wrap gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          {s.near_limit && <span>⚠ Sulco próximo do limite ({fmtNumber(s.current_tread_mm, 1)} mm; mínimo {fmtNumber(s.min_tread_mm, 1)} mm).</span>}
          {s.irregular_wear && <span>⚠ Última inspeção indicou desgaste irregular — verifique alinhamento, balanceamento e calibragem.</span>}
        </div>
      )}

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Dados do pneu" />
          <CardBody>
            <DetailList
              items={[
                { label: "DOT", value: t.dot },
                { label: "Aquisição", value: t.purchase_date ? `${fmtDate(t.purchase_date)} · ${fmtMoney(t.purchase_value)}` : fmtMoney(t.purchase_value) },
                { label: "Fornecedor", value: t.supplier },
                { label: "Sulco inicial / mínimo", value: `${fmtNumber(t.initial_tread_mm, 1)} mm / ${fmtNumber(t.min_tread_mm, 1)} mm` },
                { label: "Pressão recomendada", value: t.recommended_pressure_psi ? `${fmtNumber(t.recommended_pressure_psi, 0)} psi` : null },
                { label: "Vida útil esperada", value: t.expected_life_km ? fmtKm(t.expected_life_km) : null },
                { label: "Última inspeção", value: s.last_inspection_at ? fmtDateTime(s.last_inspection_at) : "Nunca inspecionado" },
                ...(status === "discarded"
                  ? [
                      { label: "Descartado em", value: fmtDateTime(t.discarded_at) },
                      { label: "Motivo do descarte", value: t.discard_reason },
                    ]
                  : []),
              ]}
            />
            {t.notes && <p className="mt-4 rounded-lg bg-ink-50 p-3 text-sm text-ink-600">{t.notes}</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Operações" description={operationHint(status)} />
          <CardBody className="flex flex-col gap-2 [&>button]:w-full">
            {status === "discarded" && <p className="text-sm text-ink-500">Pneu descartado. Nenhuma operação disponível.</p>}
            {!canEdit && !canInspect && <p className="text-sm text-ink-500">Seu perfil pode apenas consultar este pneu.</p>}

            {canEdit && status === "stock" &&
              (slots.length > 0 ? (
                <DialogForm
                  trigger={<><LogIn /> Instalar em veículo</>}
                  title="Instalar pneu"
                  description="Somente veículos ativos ou em manutenção com posições livres."
                  action={installTire.bind(null, id)}
                  submitLabel="Instalar"
                >
                  <VehiclePositionFields vehicles={slots} />
                  <Input name="notes" label="Observações" />
                </DialogForm>
              ) : (
                <p className="rounded-lg bg-ink-50 p-3 text-xs text-ink-600">
                  Nenhum veículo ativo com posição livre. Cadastre as posições de pneus no veículo para instalar.
                </p>
              ))}

            {canEdit && status === "installed" && (
              <>
                <DialogForm
                  trigger={<><ArrowLeftRight /> Rodízio</>}
                  title="Rodízio de pneu"
                  description={`Atual: ${formatPlate(vehiclePlate)} · ${t.position}. O km rodado na posição atual será contabilizado.`}
                  action={rotateTire.bind(null, id)}
                  variant="secondary"
                  submitLabel="Registrar rodízio"
                  defaults={{ vehicle_id: t.vehicle_id, odometer: currentVehicleKm ?? t.installed_odometer }}
                >
                  <Input
                    name="odometer"
                    label="Hodômetro do veículo atual (km)"
                    type="number"
                    inputMode="decimal"
                    required
                    min={Number(t.installed_odometer ?? 0)}
                    hint={`Instalado a ${fmtKm(t.installed_odometer)}`}
                    wrapperClassName="sm:col-span-2"
                  />
                  {slots.length > 0 ? (
                    <VehiclePositionFields
                      vehicles={slots}
                      odometerName="dest_odometer"
                      odometerLabel="Hodômetro do veículo de destino (km)"
                      currentVehicleId={t.vehicle_id}
                    />
                  ) : (
                    <p className="text-sm text-ink-600 sm:col-span-2">Não há posições livres em nenhum veículo ativo.</p>
                  )}
                  <Input name="notes" label="Observações" wrapperClassName="sm:col-span-2" />
                </DialogForm>
                <DialogForm
                  trigger={<><LogOut /> Remover do veículo</>}
                  title="Remover pneu do veículo"
                  description={`${formatPlate(vehiclePlate)} · ${t.position} — instalado a ${fmtKm(t.installed_odometer)}.`}
                  action={removeTire.bind(null, id)}
                  variant="outline"
                  submitLabel="Remover"
                  defaults={{ odometer: currentVehicleKm ?? t.installed_odometer, destination: "stock" }}
                >
                  <Input
                    name="odometer"
                    label="Hodômetro na remoção (km)"
                    type="number"
                    inputMode="decimal"
                    required
                    min={Number(t.installed_odometer ?? 0)}
                    hint="Km rodado = hodômetro − hodômetro da instalação."
                  />
                  <RemoveDestinationFields canRetread={retreadsLeft} retreadInfo={`${t.retread_count}/${t.max_retreads}`} />
                  <Input name="notes" label="Observações" wrapperClassName="sm:col-span-2" />
                </DialogForm>
              </>
            )}

            {canEdit && status === "stock" && (
              <>
                {retreadsLeft ? (
                  <DialogForm
                    trigger={<><Recycle /> Enviar para recapagem</>}
                    title="Enviar para recapagem"
                    description={`Recapagens realizadas: ${t.retread_count} de ${t.max_retreads}.`}
                    action={sendTireToService.bind(null, id, "retreading")}
                    variant="outline"
                    submitLabel="Enviar"
                  >
                    <ServiceFields />
                  </DialogForm>
                ) : (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                    Limite de recapagens atingido ({t.retread_count}/{t.max_retreads}). Não é possível enviar para recapagem.
                  </p>
                )}
                <DialogForm
                  trigger={<><Wrench /> Enviar para conserto</>}
                  title="Enviar para conserto"
                  action={sendTireToService.bind(null, id, "maintenance")}
                  variant="outline"
                  submitLabel="Enviar"
                >
                  <ServiceFields />
                </DialogForm>
              </>
            )}

            {canEdit && status === "retreading" && (
              <DialogForm
                trigger={<><Undo2 /> Retorno da recapagem</>}
                title="Retorno da recapagem"
                description={`Será registrada a ${t.retread_count + 1}ª recapagem (máx. ${t.max_retreads}). O pneu volta ao estoque.`}
                action={returnFromRetread.bind(null, id)}
                submitLabel="Registrar retorno"
                defaults={{ new_tread_mm: t.initial_tread_mm }}
              >
                <Input name="new_tread_mm" label="Novo sulco (mm)" type="number" inputMode="decimal" step="0.1" required min={Number(t.min_tread_mm)} />
                <ServiceFields />
              </DialogForm>
            )}

            {canEdit && status === "maintenance" && (
              <DialogForm
                trigger={<><Hammer /> Retorno do conserto</>}
                title="Retorno do conserto"
                description="O pneu volta ao estoque."
                action={returnFromRepair.bind(null, id)}
                submitLabel="Registrar retorno"
              >
                <ServiceFields descriptionRequired />
              </DialogForm>
            )}

            {canInspect && (status === "stock" || status === "installed") && (
              <DialogForm
                trigger={<><ClipboardCheck /> Inspeção / calibragem</>}
                title="Inspeção de sulco e calibragem"
                description="O sulco do pneu passa a ser a menor medição. Diferença ≥ 2 mm entre medições marca desgaste irregular."
                action={addInspection.bind(null, id)}
                variant="outline"
                submitLabel="Registrar inspeção"
                dialogSize="xl"
              >
                <InspectionFields
                  minTread={Number(t.min_tread_mm)}
                  recommendedPsi={t.recommended_pressure_psi ? Number(t.recommended_pressure_psi) : null}
                  defaultOdometer={status === "installed" ? currentVehicleKm : null}
                />
              </DialogForm>
            )}

            {canEdit && ["stock", "maintenance", "retreading"].includes(status) && (
              <DialogForm
                trigger={<><Ban /> Descartar</>}
                title="Descartar pneu"
                description="O pneu sai de circulação. Esta operação não pode ser desfeita."
                action={discardTire.bind(null, id)}
                variant="danger"
                submitLabel="Confirmar descarte"
              >
                <Textarea name="reason" label="Motivo do descarte" required wrapperClassName="sm:col-span-2" placeholder="Ex.: carcaça sem condições de recapagem" />
              </DialogForm>
            )}
          </CardBody>
        </Card>
      </div>

      <Tabs basePath={base} active={tab} tabs={tabs} />

      {tab === "movimentacoes" && <MovementsTab tireId={id} />}
      {tab === "inspecoes" && <InspectionsTab tireId={id} minTread={Number(t.min_tread_mm)} />}
      {tab === "anexos" && (
        <Attachments
          companyId={session.company.id}
          entityType="tire"
          entityId={id}
          title="Anexos do pneu"
          description="Notas fiscais, laudos de recapagem, fotos de avarias (até 15 MB)."
          canUpload={canEdit || can(session, "tires", "create")}
          canDelete={can(session, "tires", "delete")}
          revalidate={base}
        />
      )}
      {tab === "historico" && <AuditTrail table="tires" recordId={id} fieldLabels={FIELD_LABELS} />}
    </>
  );
}

function operationHint(status: string) {
  switch (status) {
    case "stock":
      return "Pneu disponível no estoque.";
    case "installed":
      return "Pneu rodando em um veículo.";
    case "retreading":
      return "Aguardando retorno da reformadora.";
    case "maintenance":
      return "Aguardando retorno do conserto.";
    default:
      return undefined;
  }
}

function ServiceFields({ descriptionRequired }: { descriptionRequired?: boolean }) {
  return (
    <>
      <Input name="provider" label="Fornecedor / reformadora" />
      <Input name="cost" label="Custo (R$)" type="number" inputMode="decimal" step="0.01" min={0} hint="Entra no custo total e no CPK." />
      <Textarea name="notes" label={descriptionRequired ? "Descrição do serviço" : "Observações"} required={descriptionRequired} wrapperClassName="sm:col-span-2" />
    </>
  );
}

async function MovementsTab({ tireId }: { tireId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tire_movements")
    .select(
      "id, type, from_position, to_position, from_vehicle_id, to_vehicle_id, vehicle_odometer, km_run, cost, provider, notes, moved_at, created_by, from_vehicle:vehicles!tire_movements_from_vehicle_id_fkey(plate), to_vehicle:vehicles!tire_movements_to_vehicle_id_fkey(plate)",
    )
    .eq("tire_id", tireId)
    .order("moved_at", { ascending: false })
    .limit(200);
  const names = await userNames((data ?? []).map((m) => m.created_by));
  return (
    <Card>
      <CardHeader title="Movimentações" description="Aquisição, instalações, remoções, rodízios, recapagens, consertos e descarte." />
      {!data || data.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title="Nenhuma movimentação" />
      ) : (
        <MovementTable rows={data} names={names} />
      )}
    </Card>
  );
}

async function InspectionsTab({ tireId, minTread }: { tireId: string; minTread: number }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tire_inspections")
    .select("*, vehicles(id, plate)")
    .eq("tire_id", tireId)
    .order("inspected_at", { ascending: false })
    .limit(200);
  const names = await userNames((data ?? []).map((i) => i.created_by));
  return (
    <Card>
      <CardHeader title="Inspeções e calibragens" description="Medições de sulco (externo, central, interno) e pressão." />
      {!data || data.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Nenhuma inspeção registrada" description="Registre medições de sulco e pressão periodicamente para acompanhar o desgaste e gerar alertas." />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Veículo / posição</th>
              <th className="text-right">Ext. / Centro / Int.</th>
              <th className="text-right">Sulco</th>
              <th className="text-right">Pressão</th>
              <th>Calibragem</th>
              <th>Desgaste</th>
              <th className="text-right">Hodômetro</th>
              <th>Obs.</th>
              <th>Usuário</th>
            </tr>
          </thead>
          <tbody>
            {data.map((i) => {
              const v = i.vehicles as unknown as { id: string; plate: string } | null;
              return (
                <tr key={i.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(i.inspected_at)}</td>
                  <td>{v ? <VehiclePos id={v.id} plate={v.plate} position={i.position} /> : <span className="text-ink-500">Estoque</span>}</td>
                  <td className="whitespace-nowrap text-right tabular-nums text-ink-600">
                    {[i.tread_outer_mm, i.tread_center_mm, i.tread_inner_mm].map((x) => (x === null ? "—" : fmtNumber(x, 1))).join(" / ")}
                  </td>
                  <td className={`text-right font-semibold tabular-nums ${Number(i.tread_mm) <= minTread + 1 ? "text-brand-700" : ""}`}>
                    {fmtNumber(i.tread_mm, 1)} mm
                  </td>
                  <td className="text-right tabular-nums">{i.pressure_psi !== null ? `${fmtNumber(i.pressure_psi, 0)} psi` : "—"}</td>
                  <td>{i.is_calibration ? <Badge tone="info">→ {fmtNumber(i.pressure_after_psi, 0)} psi</Badge> : <span className="text-ink-400">—</span>}</td>
                  <td>{i.irregular_wear ? <Badge tone="warning">Irregular</Badge> : <Badge tone="success">Normal</Badge>}</td>
                  <td className="text-right tabular-nums">{i.vehicle_odometer !== null ? fmtKm(i.vehicle_odometer) : "—"}</td>
                  <td className="max-w-xs text-xs text-ink-600">{i.notes ?? "—"}</td>
                  <td className="whitespace-nowrap text-xs">{(i.created_by && names.get(i.created_by)) ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

