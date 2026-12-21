import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2, Gauge, FileText, Link2, Plus, Wrench, Fuel, FileWarning, CircleDot } from "lucide-react";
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
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage/server";
import { fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate, todayISO } from "@/lib/format";
import {
  finePaymentLabels, fuelTypeLabels, tireStatusLabels, vehicleStatusLabels, vehicleTypeLabels, workOrderStatusLabels, workOrderTypeLabels,
} from "@/lib/labels";
import { VehiclePhoto } from "./vehicle-photo";
import { addOdometerReading, deleteVehicle, deleteVehicleDocument, saveVehicleDocument, uncoupleVehicles } from "../actions";

export const metadata: Metadata = { title: "Veículo" };

const DOC_TYPES = ["CRLV", "Seguro", "ANTT / RNTRC", "Tacógrafo (INMETRO)", "Licença ambiental", "AET", "Outro"];

const FIELD_LABELS: Record<string, string> = {
  plate: "Placa", brand: "Marca", model: "Modelo", status: "Status", odometer_km: "Quilometragem", branch_id: "Unidade",
  renavam: "RENAVAM", chassis: "Chassi", type: "Tipo", photo_path: "Foto", notes: "Observações",
};

export default async function VehicleDetailPage({ params, searchParams }: PageProps<"/app/veiculos/[id]">) {
  const session = await requirePermission("vehicles");
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "resumo";
  const supabase = await createClient();

  const { data: v } = await supabase.from("vehicles").select("*, branches(name)").eq("id", id).maybeSingle();
  if (!v) notFound();

  const [photoUrl, { data: couplings }, { data: docs }, { data: costs }] = await Promise.all([
    signedUrl("photos", v.photo_path),
    supabase
      .from("vehicle_couplings")
      .select("id, position, coupled_at, tractor:vehicles!vehicle_couplings_tractor_id_fkey(id, plate, brand, model, type), trailer:vehicles!vehicle_couplings_trailer_id_fkey(id, plate, brand, model, type)")
      .or(`tractor_id.eq.${id},trailer_id.eq.${id}`)
      .is("uncoupled_at", null)
      .order("position"),
    supabase.from("vehicle_documents").select("*").eq("vehicle_id", id).order("expiry_date", { ascending: true, nullsFirst: false }),
    supabase.from("cost_entries").select("category, amount").eq("vehicle_id", id),
  ]);

  const costByCat: Record<string, number> = { fuel: 0, maintenance: 0, tires: 0, fines: 0 };
  for (const c of costs ?? []) costByCat[c.category] = (costByCat[c.category] ?? 0) + Number(c.amount);
  const totalCost = Object.values(costByCat).reduce((a, b) => a + b, 0);
  const canEdit = can(session, "vehicles", "edit");
  const today = todayISO();
  const base = `/app/veiculos/${id}`;
  const branchName = (v.branches as unknown as { name: string } | null)?.name;

  const tabs = [
    { key: "resumo", label: "Resumo" },
    { key: "documentos", label: "Documentação", count: docs?.length ?? 0 },
    ...(v.tire_positions?.length && can(session, "tires") ? [{ key: "pneus", label: "Pneus" }] : []),
    ...(can(session, "maintenance") ? [{ key: "manutencao", label: "Manutenções" }] : []),
    ...(can(session, "fuel") ? [{ key: "abastecimentos", label: "Abastecimentos" }] : []),
    ...(can(session, "fines") ? [{ key: "multas", label: "Multas" }] : []),
    { key: "utilizacao", label: "Utilização" },
    { key: "anexos", label: "Fotos e anexos" },
    { key: "historico", label: "Histórico" },
  ];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Veículos", href: "/app/veiculos" }, { label: formatPlate(v.plate) }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg border-2 border-ink-900 bg-white px-2.5 py-0.5 font-mono text-xl tracking-widest">{formatPlate(v.plate)}</span>
            <span>
              {v.brand} {v.model}
            </span>
          </span>
        }
        description={`${vehicleTypeLabels[v.type]}${v.year_model ? ` · ${v.year_manufacture ?? ""}/${v.year_model}` : ""}${branchName ? ` · ${branchName}` : ""}`}
        actions={
          <>
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {can(session, "vehicles", "delete") && (
              <ConfirmAction
                action={deleteVehicle.bind(null, id)}
                title="Excluir veículo?"
                description="Esta ação não pode ser desfeita. Veículos com histórico devem ser marcados como Inativos ou Vendidos."
                confirmLabel="Excluir"
                size="md"
              >
                <Trash2 /> Excluir
              </ConfirmAction>
            )}
          </>
        }
      />

      <Tabs basePath={base} active={tab} tabs={tabs} />

      {tab === "resumo" && (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardBody className="flex flex-col gap-6 sm:flex-row">
              <VehiclePhoto vehicleId={id} companyId={session.company.id} url={photoUrl} canEdit={canEdit} />
              <div className="flex-1">
                <div className="mb-4 flex items-center gap-3">
                  <StatusBadge map={vehicleStatusLabels} value={v.status} />
                  {v.fleet_number && <Badge tone="neutral" dot={false}>Frota #{v.fleet_number}</Badge>}
                </div>
                <DetailList
                  items={[
                    { label: "Quilometragem atual", value: <strong className="text-base">{fmtKm(v.odometer_km)}</strong> },
                    { label: "RENAVAM", value: v.renavam },
                    { label: "Chassi", value: <span className="font-mono text-xs">{v.chassis ?? "—"}</span> },
                    { label: "Cor", value: v.color },
                    { label: "Combustível", value: v.fuel_type ? fuelTypeLabels[v.fuel_type] : null },
                    { label: "Tanque", value: v.tank_capacity_l ? `${fmtNumber(v.tank_capacity_l)} L` : null },
                    { label: "Consumo esperado", value: v.expected_km_per_l ? `${fmtNumber(v.expected_km_per_l, 2)} km/L` : null },
                    { label: "Eixos", value: v.axle_count },
                    { label: "Aquisição", value: v.acquisition_date ? `${fmtDate(v.acquisition_date)} · ${fmtMoney(v.acquisition_value)}` : null },
                  ]}
                />
                {v.notes && <p className="mt-4 rounded-lg bg-ink-50 p-3 text-sm text-ink-600">{v.notes}</p>}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Custos acumulados" description="Todos os lançamentos vinculados ao veículo." />
            <CardBody className="space-y-3">
              {[
                ["Combustível", costByCat.fuel, Fuel],
                ["Manutenção", costByCat.maintenance, Wrench],
                ["Pneus", costByCat.tires, CircleDot],
                ["Multas", costByCat.fines, FileWarning],
              ].map(([label, value, Icon]) => {
                const I = Icon as typeof Fuel;
                return (
                  <div key={label as string} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-ink-600">
                      <I className="size-4 text-ink-400" /> {label as string}
                    </span>
                    <span className="font-medium tabular-nums">{fmtMoney(value as number)}</span>
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t border-ink-100 pt-3 text-sm font-semibold">
                <span>Total</span>
                <span className="tabular-nums text-brand-700">{fmtMoney(totalCost)}</span>
              </div>
              {Number(v.odometer_km) > 0 && totalCost > 0 && (
                <p className="text-xs text-ink-500">≈ {fmtMoney(totalCost / Number(v.odometer_km))} por km rodado</p>
              )}
            </CardBody>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader
              title="Composição atual"
              description="Relacionamento entre cavalo mecânico, carretas e implementos."
              actions={
                <ButtonLink href="/app/veiculos/composicoes" variant="outline" size="sm">
                  <Link2 /> Gerenciar composições
                </ButtonLink>
              }
            />
            {!couplings || couplings.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-500">Este veículo não está engatado a nenhum outro.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-3 p-5">
                {couplings.map((c) => {
                  const t = c.tractor as unknown as { id: string; plate: string; brand: string; model: string };
                  const tr = c.trailer as unknown as { id: string; plate: string; brand: string; model: string };
                  const other = t.id === id ? tr : t;
                  return (
                    <div key={c.id} className="flex items-center gap-3 rounded-lg border border-ink-200 px-3 py-2">
                      <Link href={`/app/veiculos/${other.id}`} className="font-mono text-sm font-bold hover:text-brand-700">
                        {formatPlate(other.plate)}
                      </Link>
                      <span className="text-xs text-ink-500">
                        {other.brand} {other.model} · {t.id === id ? `posição ${c.position}` : "veículo trator"} · desde {fmtDate(c.coupled_at)}
                      </span>
                      {canEdit && (
                        <ConfirmAction action={uncoupleVehicles.bind(null, c.id)} title="Registrar desengate?" confirmLabel="Desengatar" danger={false} variant="ghost">
                          Desengatar
                        </ConfirmAction>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "documentos" && (
        <Card>
          <CardHeader
            title="Documentação do veículo"
            description="Validades geram alertas automáticos 30 dias antes do vencimento."
            actions={
              can(session, "vehicles", "create") && (
                <DialogForm trigger={<><Plus /> Novo documento</>} title="Novo documento" action={saveVehicleDocument.bind(null, id, null)} size="sm">
                  <DocFields />
                </DialogForm>
              )
            }
          />
          {!docs || docs.length === 0 ? (
            <EmptyState icon={FileText} title="Nenhum documento cadastrado" description="Cadastre CRLV, seguro, ANTT e demais documentos com suas validades." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Número</th>
                  <th>Emissão</th>
                  <th>Validade</th>
                  <th>Situação</th>
                  <th className="text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => {
                  const expired = d.expiry_date && d.expiry_date < today;
                  const soon = d.expiry_date && !expired && d.expiry_date <= addDays(today, 30);
                  return (
                    <tr key={d.id}>
                      <td className="font-medium text-ink-900">{d.doc_type}</td>
                      <td>{d.number ?? "—"}</td>
                      <td>{fmtDate(d.issue_date)}</td>
                      <td>{fmtDate(d.expiry_date)}</td>
                      <td>
                        {!d.expiry_date ? (
                          <Badge>Sem validade</Badge>
                        ) : expired ? (
                          <Badge tone="danger">Vencido</Badge>
                        ) : soon ? (
                          <Badge tone="warning">Vence em breve</Badge>
                        ) : (
                          <Badge tone="success">Em dia</Badge>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit && (
                            <DialogForm
                              trigger="Editar"
                              title="Editar documento"
                              variant="ghost"
                              size="sm"
                              action={saveVehicleDocument.bind(null, id, d.id)}
                              defaults={d}
                            >
                              <DocFields />
                            </DialogForm>
                          )}
                          {can(session, "vehicles", "delete") && (
                            <ConfirmAction action={deleteVehicleDocument.bind(null, id, d.id)} title="Excluir documento?" confirmLabel="Excluir" variant="ghost">
                              Excluir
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
      )}

      {tab === "pneus" && <TiresTab vehicleId={id} positions={v.tire_positions ?? []} />}
      {tab === "manutencao" && <MaintenanceTab vehicleId={id} />}
      {tab === "abastecimentos" && <FuelTab vehicleId={id} />}
      {tab === "multas" && <FinesTab vehicleId={id} />}

      {tab === "utilizacao" && (
        <UsageTab vehicleId={id} canEdit={canEdit} currentKm={Number(v.odometer_km)} />
      )}

      {tab === "anexos" && (
        <Attachments
          companyId={session.company.id}
          entityType="vehicle"
          entityId={id}
          title="Fotos e documentos digitalizados"
          canUpload={canEdit}
          canDelete={can(session, "vehicles", "delete")}
          revalidate={base}
        />
      )}

      {tab === "historico" && <AuditTrail table="vehicles" recordId={id} fieldLabels={FIELD_LABELS} />}
    </>
  );
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function DocFields() {
  return (
    <>
      <Input name="doc_type" label="Tipo de documento" required list="doc-types" />
      <datalist id="doc-types">
        {DOC_TYPES.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <Input name="number" label="Número" />
      <Input name="issue_date" label="Emissão" type="date" />
      <Input name="expiry_date" label="Validade" type="date" />
      <Textarea name="notes" label="Observações" wrapperClassName="sm:col-span-2" />
    </>
  );
}

async function UsageTab({ vehicleId, canEdit, currentKm }: { vehicleId: string; canEdit: boolean; currentKm: number }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("odometer_readings")
    .select("id, km, read_at, source, drivers(name)")
    .eq("vehicle_id", vehicleId)
    .order("read_at", { ascending: false })
    .limit(100);
  const SOURCE: Record<string, string> = { manual: "Lançamento manual", fuel: "Abastecimento", checklist: "Checklist", work_order: "Ordem de serviço", tire: "Movimentação de pneu" };
  return (
    <Card>
      <CardHeader
        title="Histórico de utilização"
        description="Leituras de hodômetro registradas por abastecimentos, checklists, OS e lançamentos manuais."
        actions={
          canEdit && (
            <DialogForm
              trigger={<><Gauge /> Registrar km</>}
              title="Registrar quilometragem"
              action={addOdometerReading.bind(null, vehicleId)}
              size="sm"
              defaults={{ km: currentKm, read_at: todayISO() }}
            >
              <Input name="km" label="Quilometragem (km)" type="number" required min={currentKm} />
              <Input name="read_at" label="Data da leitura" type="date" required />
            </DialogForm>
          )
        }
      />
      {!data || data.length === 0 ? (
        <EmptyState icon={Gauge} title="Sem leituras registradas" description="As leituras aparecem aqui conforme abastecimentos, checklists e OS são lançados." />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th className="text-right">Hodômetro</th>
              <th className="text-right">Rodado no período</th>
              <th>Origem</th>
              <th>Motorista</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r, i) => {
              const prev = data[i + 1];
              const diff = prev ? Number(r.km) - Number(prev.km) : null;
              return (
                <tr key={r.id}>
                  <td>{fmtDateTime(r.read_at)}</td>
                  <td className="text-right tabular-nums">{fmtKm(r.km)}</td>
                  <td className="text-right tabular-nums text-ink-500">{diff !== null && diff >= 0 ? `+${fmtKm(diff)}` : "—"}</td>
                  <td>{SOURCE[r.source] ?? r.source}</td>
                  <td>{(r.drivers as unknown as { name: string } | null)?.name ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function TiresTab({ vehicleId, positions }: { vehicleId: string; positions: string[] }) {
  const supabase = await createClient();
  const { data } = await supabase.from("tire_stats").select("*").eq("vehicle_id", vehicleId).eq("status", "installed");
  const byPos = new Map((data ?? []).map((t) => [t.position, t]));
  return (
    <Card>
      <CardHeader
        title="Pneus instalados"
        description="Mapa por posição. Instale, remova e faça rodízios pelo módulo de pneus."
        actions={
          <ButtonLink href={`/app/pneus?vehicle=${vehicleId}`} variant="outline" size="sm">
            Abrir no módulo de pneus
          </ButtonLink>
        }
      />
      <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {positions.map((p) => {
          const t = byPos.get(p);
          return (
            <div key={p} className={`rounded-xl border p-3 ${t ? "border-ink-200" : "border-dashed border-ink-300 bg-ink-50"}`}>
              <div className="flex items-center justify-between">
                <span className="rounded bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">{p}</span>
                {t && <StatusBadge map={tireStatusLabels} value={t.status} />}
              </div>
              {t ? (
                <Link href={`/app/pneus/${t.id}`} className="mt-2 block">
                  <p className="text-sm font-semibold text-ink-900 hover:text-brand-700">{t.serial_number}</p>
                  <p className="text-xs text-ink-500">
                    {t.brand} {t.model ?? ""} · {t.size}
                  </p>
                  <p className="mt-1 text-xs text-ink-600">
                    Sulco {t.current_tread_mm ?? "—"} mm · {fmtKm(t.km_total)}
                  </p>
                </Link>
              ) : (
                <p className="mt-3 text-xs text-ink-500">Posição vazia</p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

async function MaintenanceTab({ vehicleId }: { vehicleId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("work_orders")
    .select("id, number, type, status, problem_description, opened_at, completed_at, total_cost, odometer_km")
    .eq("vehicle_id", vehicleId)
    .order("opened_at", { ascending: false })
    .limit(100);
  return (
    <Card>
      <CardHeader
        title="Histórico de manutenção"
        actions={
          <ButtonLink href={`/app/manutencao/os/nova?vehicle=${vehicleId}`} size="sm">
            <Plus /> Nova OS
          </ButtonLink>
        }
      />
      {!data || data.length === 0 ? (
        <EmptyState icon={Wrench} title="Nenhuma manutenção registrada" />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>OS</th>
              <th>Tipo</th>
              <th>Descrição</th>
              <th>Abertura</th>
              <th>Conclusão</th>
              <th className="text-right">Custo</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.map((w) => (
              <tr key={w.id}>
                <td>
                  <Link href={`/app/manutencao/os/${w.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                    #{w.number}
                  </Link>
                </td>
                <td>{workOrderTypeLabels[w.type]}</td>
                <td className="max-w-sm truncate">{w.problem_description}</td>
                <td>{fmtDate(w.opened_at)}</td>
                <td>{fmtDate(w.completed_at)}</td>
                <td className="text-right tabular-nums">{fmtMoney(w.total_cost)}</td>
                <td>
                  <StatusBadge map={workOrderStatusLabels} value={w.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function FuelTab({ vehicleId }: { vehicleId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("fuel_entries")
    .select("id, fueled_at, odometer_km, liters, total_amount, km_per_liter, station, flags")
    .eq("vehicle_id", vehicleId)
    .order("fueled_at", { ascending: false })
    .limit(100);
  const withKml = (data ?? []).filter((f) => f.km_per_liter);
  const avg = withKml.length ? withKml.reduce((a, f) => a + Number(f.km_per_liter), 0) / withKml.length : null;
  return (
    <Card>
      <CardHeader title="Abastecimentos" description={avg ? `Consumo médio: ${fmtNumber(avg, 2)} km/L` : undefined} />
      {!data || data.length === 0 ? (
        <EmptyState icon={Fuel} title="Nenhum abastecimento registrado" />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th className="text-right">Hodômetro</th>
              <th className="text-right">Litros</th>
              <th className="text-right">Valor</th>
              <th className="text-right">km/L</th>
              <th>Posto</th>
              <th>Alertas</th>
            </tr>
          </thead>
          <tbody>
            {data.map((f) => (
              <tr key={f.id}>
                <td>
                  <Link href={`/app/abastecimento/${f.id}`} className="hover:text-brand-700">
                    {fmtDateTime(f.fueled_at)}
                  </Link>
                </td>
                <td className="text-right tabular-nums">{fmtKm(f.odometer_km)}</td>
                <td className="text-right tabular-nums">{fmtNumber(f.liters, 1)}</td>
                <td className="text-right tabular-nums">{fmtMoney(f.total_amount)}</td>
                <td className="text-right tabular-nums">{f.km_per_liter ? fmtNumber(f.km_per_liter, 2) : "—"}</td>
                <td>{f.station ?? "—"}</td>
                <td>{f.flags?.length ? <Badge tone="warning">{f.flags.length} divergência(s)</Badge> : <span className="text-ink-400">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function FinesTab({ vehicleId }: { vehicleId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("fines")
    .select("id, ait_number, description, infraction_at, amount, due_date, payment_status, drivers(name)")
    .eq("vehicle_id", vehicleId)
    .order("infraction_at", { ascending: false });
  return (
    <Card>
      <CardHeader title="Multas do veículo" />
      {!data || data.length === 0 ? (
        <EmptyState icon={FileWarning} title="Nenhuma multa registrada" />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>AIT</th>
              <th>Infração</th>
              <th>Data</th>
              <th>Condutor</th>
              <th className="text-right">Valor</th>
              <th>Vencimento</th>
              <th>Pagamento</th>
            </tr>
          </thead>
          <tbody>
            {data.map((f) => (
              <tr key={f.id}>
                <td>
                  <Link href={`/app/multas/${f.id}`} className="font-medium hover:text-brand-700">
                    {f.ait_number}
                  </Link>
                </td>
                <td className="max-w-xs truncate">{f.description}</td>
                <td>{fmtDate(f.infraction_at)}</td>
                <td>{(f.drivers as unknown as { name: string } | null)?.name ?? "—"}</td>
                <td className="text-right tabular-nums">{fmtMoney(f.amount)}</td>
                <td>{fmtDate(f.due_date)}</td>
                <td>
                  <StatusBadge map={finePaymentLabels} value={f.payment_status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
