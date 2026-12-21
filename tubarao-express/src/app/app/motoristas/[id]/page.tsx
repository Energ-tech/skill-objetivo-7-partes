import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, FileWarning, Fuel, Pencil, Power, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DetailList } from "@/components/ui/detail-list";
import { Tabs } from "@/components/ui/tabs";
import { Table } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Attachments } from "@/components/app/attachments";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNumber, formatPlate, todayISO } from "@/lib/format";
import { checklistKindLabels, finePaymentLabels, fineSeverityLabels } from "@/lib/labels";
import { deleteDriver, setDriverActive } from "../actions";
import { addDaysISO, cnhStatus, formatCpf, formatPhone } from "../utils";

export const metadata: Metadata = { title: "Motorista" };

const FIELD_LABELS: Record<string, string> = {
  name: "Nome", cpf: "CPF", cnh_number: "Nº CNH", cnh_category: "Categoria", cnh_expiry: "Validade CNH", phone: "Telefone",
  email: "E-mail", branch_id: "Unidade", profile_id: "Usuário vinculado", active: "Ativo", notes: "Observações",
};

type Plate = { plate: string } | null;

export default async function DriverDetailPage({ params, searchParams }: PageProps<"/app/motoristas/[id]">) {
  const session = await requirePermission("drivers");
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "resumo";
  const supabase = await createClient();

  const { data: d } = await supabase.from("drivers").select("*, branches(name), profiles(full_name, email)").eq("id", id).maybeSingle();
  if (!d) notFound();

  const today = todayISO();
  const since = `${addDaysISO(today, -365)}T00:00:00-03:00`;
  const canFuel = can(session, "fuel");
  const canFines = can(session, "fines");
  const canChecklists = can(session, "checklists");

  const [fuel12, fines12, check12, fuelAll, finesAll, checkAll] = await Promise.all([
    canFuel ? supabase.from("fuel_entries").select("liters, total_amount").eq("driver_id", id).gte("fueled_at", since) : Promise.resolve({ data: [] }),
    canFines ? supabase.from("fines").select("points, amount").eq("driver_id", id).gte("infraction_at", since) : Promise.resolve({ data: [] }),
    canChecklists
      ? supabase.from("checklists").select("id", { count: "exact", head: true }).eq("driver_id", id).gte("performed_at", since)
      : Promise.resolve({ count: 0 }),
    canFuel ? supabase.from("fuel_entries").select("id", { count: "exact", head: true }).eq("driver_id", id) : Promise.resolve({ count: 0 }),
    canFines ? supabase.from("fines").select("id", { count: "exact", head: true }).eq("driver_id", id) : Promise.resolve({ count: 0 }),
    canChecklists ? supabase.from("checklists").select("id", { count: "exact", head: true }).eq("driver_id", id) : Promise.resolve({ count: 0 }),
  ]);

  const fuelRows = (fuel12.data ?? []) as { liters: number; total_amount: number }[];
  const fineRows = (fines12.data ?? []) as { points: number | null; amount: number }[];
  const liters = fuelRows.reduce((a, f) => a + Number(f.liters), 0);
  const fuelSpent = fuelRows.reduce((a, f) => a + Number(f.total_amount), 0);
  const points = fineRows.reduce((a, f) => a + Number(f.points ?? 0), 0);
  const finesAmount = fineRows.reduce((a, f) => a + Number(f.amount), 0);
  const links = (fuelAll.count ?? 0) + (finesAll.count ?? 0) + (checkAll.count ?? 0);

  const st = cnhStatus(d.cnh_expiry, today);
  const base = `/app/motoristas/${id}`;
  const branchName = (d.branches as unknown as { name: string } | null)?.name;
  const user = d.profiles as unknown as { full_name: string; email: string | null } | null;
  const canEdit = can(session, "drivers", "edit");

  const tabs = [
    { key: "resumo", label: "Resumo" },
    ...(canFuel ? [{ key: "abastecimentos", label: "Abastecimentos", count: fuelAll.count ?? 0 }] : []),
    ...(canFines ? [{ key: "multas", label: "Multas", count: finesAll.count ?? 0 }] : []),
    ...(canChecklists ? [{ key: "checklists", label: "Checklists", count: checkAll.count ?? 0 }] : []),
    { key: "anexos", label: "Anexos" },
    { key: "historico", label: "Histórico" },
  ];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Motoristas", href: "/app/motoristas" }, { label: d.name }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {d.name}
            {d.active ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Inativo</Badge>}
          </span>
        }
        description={[`CPF ${formatCpf(d.cpf)}`, branchName].filter(Boolean).join(" · ")}
        actions={
          <>
            {canEdit && (
              <ButtonLink href={`${base}/editar`} variant="outline">
                <Pencil /> Editar
              </ButtonLink>
            )}
            {canEdit && (
              <ConfirmAction
                action={setDriverActive.bind(null, id, !d.active)}
                title={d.active ? "Inativar motorista?" : "Reativar motorista?"}
                description={
                  d.active
                    ? "O motorista deixa de aparecer nas listas de seleção de checklists e abastecimentos. O histórico é preservado."
                    : "O motorista volta a ficar disponível para checklists e abastecimentos."
                }
                confirmLabel={d.active ? "Inativar" : "Reativar"}
                danger={false}
                variant="outline"
                size="md"
              >
                <Power /> {d.active ? "Inativar" : "Reativar"}
              </ConfirmAction>
            )}
            {can(session, "drivers", "delete") && (
              <ConfirmAction
                action={deleteDriver.bind(null, id)}
                title="Excluir motorista?"
                description={
                  links > 0
                    ? `Este motorista possui ${links} registro(s) vinculado(s) (abastecimentos, multas ou checklists) e não pode ser excluído. Recomendamos inativar o cadastro para preservar o histórico.`
                    : "Esta ação não pode ser desfeita. Os anexos do motorista também deixarão de ser exibidos."
                }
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
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Checklists (12 meses)" value={canChecklists ? (check12.count ?? 0) : "—"} icon={ClipboardCheck} href={canChecklists ? `${base}?tab=checklists` : undefined} />
            <StatCard
              label="Abastecimentos (12 meses)"
              value={canFuel ? fuelRows.length : "—"}
              hint={canFuel && fuelRows.length ? `${fmtNumber(liters, 0)} L · ${fmtMoney(fuelSpent)}` : undefined}
              icon={Fuel}
              href={canFuel ? `${base}?tab=abastecimentos` : undefined}
            />
            <StatCard
              label="Multas (12 meses)"
              value={canFines ? fineRows.length : "—"}
              hint={canFines && fineRows.length ? fmtMoney(finesAmount) : undefined}
              icon={FileWarning}
              tone={fineRows.length ? "warning" : "neutral"}
              href={canFines ? `${base}?tab=multas` : undefined}
            />
            <StatCard
              label="Pontos na CNH (12 meses)"
              value={canFines ? points : "—"}
              hint={canFines ? (points >= 20 ? "Atenção: limite de pontuação próximo" : "Soma das infrações registradas") : undefined}
              tone={points >= 20 ? "danger" : points > 0 ? "warning" : "success"}
            />
          </div>
          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Dados do motorista" />
              <CardBody>
                <DetailList
                  items={[
                    { label: "Nome", value: d.name },
                    { label: "CPF", value: <span className="tabular-nums">{formatCpf(d.cpf)}</span> },
                    { label: "Telefone", value: formatPhone(d.phone) },
                    { label: "E-mail", value: d.email ? <a href={`mailto:${d.email}`} className="hover:text-brand-700">{d.email}</a> : null },
                    { label: "Unidade", value: branchName ?? null },
                    {
                      label: "Usuário do sistema",
                      value: user ? `${user.full_name}${user.email ? ` (${user.email})` : ""}` : <span className="text-ink-400">Sem acesso ao sistema</span>,
                    },
                  ]}
                />
                {d.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-ink-50 p-3 text-sm text-ink-600">{d.notes}</p>}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Habilitação (CNH)" />
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {d.cnh_category && <Badge tone="brand" dot={false}>Categoria {d.cnh_category}</Badge>}
                </div>
                <DetailList
                  items={[
                    { label: "Nº de registro", value: d.cnh_number ? <span className="whitespace-nowrap tabular-nums">{d.cnh_number}</span> : null },
                    { label: "Validade", value: fmtDate(d.cnh_expiry) },
                  ]}
                />
                <p className="text-xs text-ink-500">Anexe a CNH digitalizada na aba Anexos. Alertas são gerados 30 dias antes do vencimento.</p>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {tab === "abastecimentos" && canFuel && <FuelTab driverId={id} />}
      {tab === "multas" && canFines && <FinesTab driverId={id} />}
      {tab === "checklists" && canChecklists && <ChecklistsTab driverId={id} />}

      {tab === "anexos" && (
        <Attachments
          companyId={session.company.id}
          entityType="driver"
          entityId={id}
          title="CNH digitalizada e documentos"
          description="CNH, comprovantes e certificados (MOPP, cursos). PDF ou imagem de até 15 MB."
          canUpload={canEdit}
          canDelete={can(session, "drivers", "delete") || canEdit}
          revalidate={base}
          category="CNH"
        />
      )}

      {tab === "historico" && <AuditTrail table="drivers" recordId={id} fieldLabels={FIELD_LABELS} />}
    </>
  );
}

async function FuelTab({ driverId }: { driverId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("fuel_entries")
    .select("id, fueled_at, odometer_km, liters, total_amount, km_per_liter, station, flags, reviewed, vehicles(plate)")
    .eq("driver_id", driverId)
    .order("fueled_at", { ascending: false })
    .limit(50);
  return (
    <Card>
      <CardHeader title="Abastecimentos" description="Últimos 50 lançamentos realizados por este motorista." />
      {!data || data.length === 0 ? (
        <EmptyState icon={Fuel} title="Nenhum abastecimento registrado" description="Os abastecimentos lançados com este motorista aparecerão aqui." />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Veículo</th>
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
                  <Link href={`/app/abastecimento/${f.id}`} className="font-medium hover:text-brand-700">
                    {fmtDateTime(f.fueled_at)}
                  </Link>
                </td>
                <td className="font-mono text-xs font-bold">{formatPlate((f.vehicles as unknown as Plate)?.plate)}</td>
                <td className="text-right tabular-nums">{fmtKm(f.odometer_km)}</td>
                <td className="text-right tabular-nums">{fmtNumber(f.liters, 1)}</td>
                <td className="text-right tabular-nums">{fmtMoney(f.total_amount)}</td>
                <td className="text-right tabular-nums">{f.km_per_liter ? fmtNumber(f.km_per_liter, 2) : "—"}</td>
                <td>{f.station ?? "—"}</td>
                <td>
                  {f.flags?.length ? (
                    <Badge tone={f.reviewed ? "neutral" : "warning"}>{f.reviewed ? "Revisado" : `${f.flags.length} divergência(s)`}</Badge>
                  ) : (
                    <span className="text-ink-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function FinesTab({ driverId }: { driverId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("fines")
    .select("id, infraction_at, plate, ait_number, description, severity, points, amount, payment_status")
    .eq("driver_id", driverId)
    .order("infraction_at", { ascending: false })
    .limit(50);
  return (
    <Card>
      <CardHeader title="Multas" description="Infrações atribuídas a este motorista." />
      {!data || data.length === 0 ? (
        <EmptyState icon={FileWarning} title="Nenhuma multa atribuída" description="Quando uma multa for registrada com este condutor, ela aparecerá aqui." />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th>AIT</th>
              <th>Veículo</th>
              <th>Infração</th>
              <th className="text-right">Pontos</th>
              <th className="text-right">Valor</th>
              <th>Pagamento</th>
            </tr>
          </thead>
          <tbody>
            {data.map((f) => (
              <tr key={f.id}>
                <td className="whitespace-nowrap">
                  <Link href={`/app/multas/${f.id}`} className="font-medium hover:text-brand-700">
                    {fmtDate(f.infraction_at)}
                  </Link>
                </td>
                <td className="font-mono text-xs">{f.ait_number}</td>
                <td className="font-mono text-xs font-bold">{formatPlate(f.plate)}</td>
                <td className="max-w-80">
                  <span className="line-clamp-2">{f.description}</span>
                  {f.severity && <span className="text-xs text-ink-500">{fineSeverityLabels[f.severity]}</span>}
                </td>
                <td className="text-right tabular-nums">{f.points ?? "—"}</td>
                <td className="text-right tabular-nums">{fmtMoney(f.amount)}</td>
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

async function ChecklistsTab({ driverId }: { driverId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("checklists")
    .select("id, performed_at, kind, odometer_km, issues_count, has_critical_issue, vehicles(plate)")
    .eq("driver_id", driverId)
    .order("performed_at", { ascending: false })
    .limit(50);
  return (
    <Card>
      <CardHeader title="Checklists" description="Inspeções de saída e retorno realizadas pelo motorista." />
      {!data || data.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Nenhum checklist realizado" description="Os checklists preenchidos por este motorista aparecerão aqui." />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Tipo</th>
              <th>Veículo</th>
              <th className="text-right">Hodômetro</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/app/checklists/${c.id}`} className="font-medium hover:text-brand-700">
                    {fmtDateTime(c.performed_at)}
                  </Link>
                </td>
                <td>{checklistKindLabels[c.kind] ?? c.kind}</td>
                <td className="font-mono text-xs font-bold">{formatPlate((c.vehicles as unknown as Plate)?.plate)}</td>
                <td className="text-right tabular-nums">{fmtKm(c.odometer_km)}</td>
                <td>
                  {c.has_critical_issue ? (
                    <Badge tone="danger">Item crítico</Badge>
                  ) : c.issues_count > 0 ? (
                    <Badge tone="warning">{c.issues_count} problema(s)</Badge>
                  ) : (
                    <Badge tone="success">Sem problemas</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
