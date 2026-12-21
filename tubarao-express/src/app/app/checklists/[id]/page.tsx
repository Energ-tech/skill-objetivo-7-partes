import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink, MapPin, MinusCircle, ShieldAlert, Wrench, XCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DetailList } from "@/components/ui/detail-list";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage/server";
import { cn, fmtDateTime, fmtKm, formatPlate } from "@/lib/format";
import { checklistKindLabels, workOrderPriorityLabels, workOrderStatusLabels } from "@/lib/labels";
import { groupBySection, syncStatusLabels, type Answer } from "../shared";

export const metadata: Metadata = { title: "Checklist" };

const FIELD_LABELS: Record<string, string> = {
  work_order_id: "OS gerada", sync_status: "Sincronização", sync_notes: "Notas de sincronização", notes: "Observações",
  odometer_km: "Hodômetro", driver_name: "Motorista", answers: "Respostas", issues_count: "Problemas",
};

export default async function ChecklistDetailPage({ params }: PageProps<"/app/checklists/[id]">) {
  const session = await requirePermission("checklists");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("checklists")
    .select("*, vehicles(id, plate, brand, model), checklist_templates(name, version)")
    .eq("id", id)
    .maybeSingle();
  if (!c) notFound();

  const canSeeWo = can(session, "maintenance");
  const [photos, woRes, subRes] = await Promise.all([
    Promise.all(((c.photo_paths ?? []) as string[]).map(async (p) => ({ path: p, url: await signedUrl("photos", p) }))),
    c.work_order_id && canSeeWo
      ? supabase.from("work_orders").select("id, number, status, priority").eq("id", c.work_order_id).maybeSingle()
      : Promise.resolve({ data: null }),
    c.submitted_by ? supabase.from("profiles").select("full_name").eq("id", c.submitted_by).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const wo = woRes.data as { id: string; number: number; status: string; priority: string } | null;

  const v = c.vehicles as unknown as { id: string; plate: string; brand: string; model: string } | null;
  const tpl = c.checklist_templates as unknown as { name: string; version: number } | null;
  const submitter = subRes.data as { full_name: string } | null;
  const answers = (c.answers ?? []) as Answer[];
  const sections = groupBySection(answers);
  const counts = { ok: 0, nok: 0, na: 0 };
  for (const a of answers) counts[a.status]++;
  const hasGeo = c.latitude != null && c.longitude != null;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Checklists", href: "/app/checklists" }, { label: `${v ? formatPlate(v.plate) : "Checklist"} · ${fmtDateTime(c.performed_at)}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {v && <span className="rounded-lg border-2 border-ink-900 bg-white px-2.5 py-0.5 font-mono text-xl tracking-widest">{formatPlate(v.plate)}</span>}
            <span>Checklist de {checklistKindLabels[c.kind]?.toLowerCase()}</span>
          </span>
        }
        description={`${fmtDateTime(c.performed_at)} · ${c.driver_name}${tpl ? ` · ${tpl.name}` : ""}`}
        actions={
          v && can(session, "vehicles") ? (
            <ButtonLink href={`/app/veiculos/${v.id}`} variant="outline">
              Ver veículo
            </ButtonLink>
          ) : null
        }
      />

      {c.issues_count > 0 && (
        <div
          className={cn(
            "mb-6 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center",
            c.has_critical_issue ? "border-brand-200 bg-brand-50 text-brand-900" : "border-amber-200 bg-amber-50 text-amber-900",
          )}
        >
          {c.has_critical_issue ? <ShieldAlert className="size-6 shrink-0" /> : <AlertTriangle className="size-6 shrink-0" />}
          <div className="flex-1 text-sm">
            <p className="font-semibold">
              {c.issues_count} problema(s) apontado(s){c.has_critical_issue ? ", incluindo item crítico" : ""}.
            </p>
            <p>
              {c.work_order_id
                ? "Uma ordem de serviço corretiva foi aberta automaticamente."
                : "Nenhuma ordem de serviço vinculada (pode ter sido excluída)."}
            </p>
          </div>
          {c.work_order_id &&
            (canSeeWo ? (
              <ButtonLink href={`/app/manutencao/os/${c.work_order_id}`} variant="secondary">
                <Wrench /> OS {wo ? `#${wo.number}` : ""}
              </ButtonLink>
            ) : (
              <Badge tone="info">OS aberta</Badge>
            ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Respostas"
              description={`${answers.length} itens · ${counts.ok} OK · ${counts.nok} com problema · ${counts.na} não se aplica`}
            />
            <div className="divide-y divide-ink-100">
              {sections.map((s) => {
                const nok = s.items.filter((i) => i.status === "nok").length;
                return (
                  <section key={s.section} className="px-5 py-4">
                    <h4 className="mb-2 flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
                      {s.section}
                      {nok > 0 && <Badge tone="danger">{nok} problema(s)</Badge>}
                    </h4>
                    <ul className="space-y-1.5">
                      {s.items.map((a) => (
                        <li
                          key={a.item_id}
                          className={cn(
                            "flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-sm",
                            a.status === "nok" && (a.critical ? "bg-brand-50 ring-1 ring-brand-200" : "bg-amber-50 ring-1 ring-amber-200"),
                          )}
                        >
                          {a.status === "ok" ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="OK" />
                          ) : a.status === "nok" ? (
                            <XCircle className="mt-0.5 size-4 shrink-0 text-brand-600" aria-label="Problema" />
                          ) : (
                            <MinusCircle className="mt-0.5 size-4 shrink-0 text-ink-400" aria-label="Não se aplica" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className={cn(a.status === "na" ? "text-ink-500" : "text-ink-900", a.status === "nok" && "font-medium")}>
                              {a.label}
                              {a.critical && (
                                <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-brand-100 px-1.5 py-px text-[10px] font-semibold text-brand-700">
                                  <ShieldAlert className="size-3" /> crítico
                                </span>
                              )}
                            </p>
                            {a.note && <p className="mt-0.5 text-xs text-ink-700">“{a.note}”</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Fotos" description={photos.length ? `${photos.length} foto(s) registradas pelo motorista.` : undefined} />
            <CardBody>
              {photos.length === 0 ? (
                <p className="text-sm text-ink-500">Nenhuma foto foi anexada a este checklist.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {photos.map((p, i) =>
                    p.url ? (
                      <a key={p.path} href={p.url} target="_blank" rel="noreferrer" className="group block overflow-hidden rounded-lg border border-ink-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={`Foto ${i + 1}`} className="aspect-square w-full object-cover transition-transform group-hover:scale-105" />
                      </a>
                    ) : (
                      <div key={p.path} className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-ink-300 text-xs text-ink-500">
                        Foto indisponível
                      </div>
                    ),
                  )}
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Dados do checklist" />
            <CardBody>
              <DetailList
                items={[
                  { label: "Veículo", value: v ? `${formatPlate(v.plate)} · ${v.brand} ${v.model}` : "—" },
                  { label: "Hodômetro", value: <strong>{fmtKm(c.odometer_km)}</strong> },
                  { label: "Motorista", value: c.driver_name },
                  { label: "Tipo", value: checklistKindLabels[c.kind] },
                  { label: "Modelo", value: tpl ? `${tpl.name} (v${c.template_version ?? "?"})` : c.template_version ? `Removido (v${c.template_version})` : "—" },
                  { label: "Realizado em", value: fmtDateTime(c.performed_at) },
                  { label: "Enviado por", value: submitter?.full_name ?? "—" },
                  {
                    label: "Localização",
                    value: hasGeo ? (
                      <a
                        href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-brand-700 hover:underline"
                      >
                        <MapPin className="size-3.5" /> {Number(c.latitude).toFixed(5)}, {Number(c.longitude).toFixed(5)} <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      "Não registrada"
                    ),
                  },
                  {
                    label: "OS gerada",
                    value: wo ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/app/manutencao/os/${wo.id}`} className="font-medium text-brand-700 hover:underline">
                          #{wo.number}
                        </Link>
                        <StatusBadge map={workOrderStatusLabels} value={wo.status} />
                        <StatusBadge map={workOrderPriorityLabels} value={wo.priority} />
                      </span>
                    ) : c.work_order_id ? (
                      "Aberta"
                    ) : (
                      "—"
                    ),
                  },
                ]}
              />
              {c.notes && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Observações</p>
                  <p className="mt-1 whitespace-pre-line rounded-lg bg-ink-50 p-3 text-sm text-ink-700">{c.notes}</p>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Assinatura" description={c.driver_name} />
            <CardBody>
              {c.signature_data ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.signature_data} alt={`Assinatura de ${c.driver_name}`} className="h-32 w-full rounded-lg border border-ink-200 bg-white object-contain" />
              ) : (
                <p className="text-sm text-ink-500">Sem assinatura.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Sincronização" />
            <CardBody className="space-y-2 text-sm">
              <StatusBadge map={syncStatusLabels} value={c.sync_status} />
              <p className="text-ink-600">
                Criado no aparelho: {fmtDateTime(c.device_created_at)}
                <br />
                Recebido no servidor: {fmtDateTime(c.created_at)}
              </p>
              {c.sync_notes && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">{c.sync_notes}</p>}
              <p className="font-mono text-[11px] text-ink-400">ID do aparelho: {c.client_id}</p>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-6">
        <AuditTrail table="checklists" recordId={id} fieldLabels={FIELD_LABELS} />
      </div>
    </>
  );
}
