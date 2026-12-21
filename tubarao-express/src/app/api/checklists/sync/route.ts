import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/actions";
import { fmtKm, formatPlate } from "@/lib/format";

export const dynamic = "force-dynamic";

const answerSchema = z.object({
  item_id: z.string().min(1).max(64),
  section: z.string().max(80).default("Geral"),
  label: z.string().min(1).max(200),
  status: z.enum(["ok", "nok", "na"]),
  note: z.string().max(500).nullish(),
  critical: z.boolean().default(false),
});

const payloadSchema = z.object({
  client_id: z.uuid({ error: "Identificador do checklist inválido" }),
  template_id: z.uuid().nullish(),
  template_version: z.number().int().positive().nullish(),
  kind: z.enum(["departure", "return", "custom"], { error: "Tipo de checklist inválido" }),
  vehicle_id: z.uuid({ error: "Veículo inválido" }),
  driver_id: z.uuid().nullish(),
  driver_name: z.string().trim().max(120).nullish(),
  odometer_km: z.number().min(0, "Hodômetro inválido").max(99_999_999, "Hodômetro acima do permitido").nullish(),
  performed_at: z.iso.datetime({ offset: true, error: "Data/hora inválida" }),
  device_created_at: z.iso.datetime({ offset: true }).nullish(),
  answers: z.array(answerSchema).min(1, "O checklist não possui respostas").max(300),
  notes: z.string().max(2000).nullish(),
  signature_data: z
    .string({ error: "Assinatura obrigatória" })
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Assinatura em formato inválido")
    .max(1_500_000, "Assinatura muito grande"),
  photo_paths: z.array(z.string().min(1).max(400)).max(20, "Máximo de 20 fotos").default([]),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
});

const OFFLINE_THRESHOLD_MS = 2 * 60 * 1000;

function fail(message: string, status = 422) {
  return NextResponse.json({ status: "error", message }, { status });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return fail("Sua sessão expirou. Entre novamente para enviar.", 401);
  if (!can(session, "checklists", "create")) return fail("Você não tem permissão para registrar checklists.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Conteúdo inválido (JSON esperado).", 400);
  }
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(`Dados inválidos: ${issue.message}${issue.path.length ? ` (${issue.path.join(".")})` : ""}.`, 400);
  }
  const d = parsed.data;
  const companyId = session.company.id;
  const supabase = await createClient();

  // Idempotência: o mesmo client_id já foi recebido
  const { data: existing } = await supabase
    .from("checklists")
    .select("id, work_order_id, sync_status, sync_notes")
    .eq("client_id", d.client_id)
    .maybeSingle();
  if (existing) return NextResponse.json({ status: "duplicate", ...existing });

  // Fotos precisam estar na pasta da empresa
  if (d.photo_paths.some((p) => !p.startsWith(`${companyId}/`) || p.includes("..")))
    return fail("Caminho de foto inválido para esta empresa.", 400);

  // Veículo
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id, plate, status, odometer_km")
    .eq("id", d.vehicle_id)
    .maybeSingle();
  if (!vehicle) return fail("Veículo não encontrado ou sem permissão de acesso. O checklist não foi registrado.");
  if (vehicle.status === "inactive" || vehicle.status === "sold")
    return fail(
      `O veículo ${formatPlate(vehicle.plate)} está ${vehicle.status === "sold" ? "vendido" : "inativo"} e não pode receber checklists. Fale com o gestor da frota.`,
    );

  const conflicts: string[] = [];

  // Modelo
  let templateItems: { id: string; critical?: boolean }[] | null = null;
  if (d.template_id) {
    const { data: tpl } = await supabase.from("checklist_templates").select("id, version, items, active").eq("id", d.template_id).maybeSingle();
    if (!tpl) conflicts.push("O modelo usado foi removido depois que o checklist foi baixado no aparelho.");
    else {
      templateItems = (tpl.items ?? []) as { id: string; critical?: boolean }[];
      if (d.template_version != null && Number(tpl.version) !== d.template_version)
        conflicts.push(`Modelo alterado desde o preenchimento (aparelho usou a versão ${d.template_version}; versão atual ${tpl.version}).`);
      else if (!tpl.active) conflicts.push("O modelo foi desativado depois que o checklist foi baixado no aparelho.");
    }
  }

  // Hodômetro
  if (d.odometer_km != null && d.odometer_km < Number(vehicle.odometer_km))
    conflicts.push(
      `Hodômetro informado (${fmtKm(d.odometer_km)}) menor que o atual do veículo (${fmtKm(vehicle.odometer_km)}); a quilometragem do veículo não foi alterada.`,
    );

  // Motorista
  let driverId: string | null = d.driver_id ?? null;
  let driverName = d.driver_name?.trim() || "";
  if (session.profile.role === "driver") {
    const { data: me } = await supabase.from("drivers").select("id, name").eq("profile_id", session.userId).limit(1).maybeSingle();
    if (!me) return fail("Seu usuário não está vinculado a um cadastro de motorista. Peça ao gestor para fazer o vínculo.", 403);
    driverId = me.id;
    driverName = me.name;
  } else if (driverId) {
    const { data: drv } = await supabase.from("drivers").select("id, name").eq("id", driverId).maybeSingle();
    if (!drv) return fail("Motorista não encontrado ou sem permissão de acesso.");
    driverName = drv.name;
  }
  if (!driverName) return fail("Informe o nome do motorista.", 400);

  // Respostas: problema exige observação; criticidade vem do modelo atual quando o item existe
  const critMap = new Map((templateItems ?? []).map((i) => [i.id, !!i.critical]));
  const answers = d.answers.map((a) => ({
    item_id: a.item_id,
    section: a.section,
    label: a.label,
    status: a.status,
    note: a.note?.trim() || null,
    critical: critMap.has(a.item_id) ? critMap.get(a.item_id)! : a.critical,
  }));
  const missingNote = answers.find((a) => a.status === "nok" && !a.note);
  if (missingNote) return fail(`Descreva o problema do item "${missingNote.label}".`, 400);
  const issues = answers.filter((a) => a.status === "nok");
  const hasCritical = issues.some((a) => a.critical);

  // Datas: evita horário do aparelho no futuro
  const now = Date.now();
  let performedAt = new Date(d.performed_at).getTime();
  if (performedAt > now + 5 * 60 * 1000) {
    conflicts.push("Data/hora do aparelho estava adiantada; registrada a hora do recebimento.");
    performedAt = now;
  }
  const deviceCreated = d.device_created_at ? new Date(d.device_created_at).getTime() : performedAt;
  const syncStatus = conflicts.length ? "conflict" : now - deviceCreated > OFFLINE_THRESHOLD_MS ? "synced" : "online";

  const { data: inserted, error } = await supabase
    .from("checklists")
    .insert({
      company_id: companyId,
      client_id: d.client_id,
      template_id: templateItems ? d.template_id : null,
      template_version: d.template_version ?? null,
      kind: d.kind,
      vehicle_id: vehicle.id,
      driver_id: driverId,
      driver_name: driverName,
      odometer_km: d.odometer_km ?? null,
      performed_at: new Date(performedAt).toISOString(),
      answers,
      issues_count: issues.length,
      has_critical_issue: hasCritical,
      notes: d.notes?.trim() || null,
      signature_data: d.signature_data,
      photo_paths: d.photo_paths,
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      sync_status: syncStatus,
      sync_notes: conflicts.length ? conflicts.join(" ") : null,
      device_created_at: d.device_created_at ?? null,
      submitted_by: session.userId,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      const { data: dup } = await supabase.from("checklists").select("id, work_order_id").eq("client_id", d.client_id).maybeSingle();
      return NextResponse.json({ status: "duplicate", id: dup?.id ?? null, work_order_id: dup?.work_order_id ?? null });
    }
    console.error("checklist sync", error);
    return fail(dbErrorMessage(error), error.code === "42501" ? 403 : 422);
  }

  // A OS é criada pelo gatilho do banco; relê para obter o vínculo.
  const { data: saved } = await supabase.from("checklists").select("id, work_order_id").eq("id", inserted.id).maybeSingle();
  if (issues.length) await supabase.rpc("refresh_alerts", { p_company: null });

  revalidatePath("/app/checklists");
  return NextResponse.json(
    {
      status: "created",
      id: inserted.id,
      work_order_id: saved?.work_order_id ?? null,
      sync_status: syncStatus,
      sync_notes: conflicts.length ? conflicts.join(" ") : null,
    },
    { status: 201 },
  );
}
