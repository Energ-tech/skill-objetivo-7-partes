"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors,
  zBool, zDate, zNumber, zOptDate, zOptNumber, zOptUuid, zRequired, zText, zUuid,
} from "@/lib/actions";
import { todayISO } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import { DEFAULT_CATALOG, MAINTENANCE_CATEGORIES, WO_OPEN_STATUSES, WO_PRIORITIES, WO_TYPES } from "./constants";

type Supa = Awaited<ReturnType<typeof createClient>>;

async function refreshAlerts(supabase: Supa) {
  await supabase.rpc("refresh_alerts", { p_company: null });
}

function revalidateMaintenance(woId?: string) {
  revalidatePath("/app/manutencao");
  revalidatePath("/app/manutencao/planos");
  if (woId) revalidatePath(`/app/manutencao/os/${woId}`);
}

const dateTimeOf = (d: string) => `${d}T12:00:00-03:00`;

// =====================================================================
// Ordens de serviço
// =====================================================================
const woBaseSchema = z.object({
  type: z.enum(WO_TYPES, { error: "Selecione o tipo" }),
  priority: z.enum(WO_PRIORITIES, { error: "Selecione a prioridade" }),
  problem_description: zRequired("Descrição do problema", 2000),
  requested_services: zText(4000),
  responsible_id: zOptUuid("Responsável"),
  responsible_name: zText(120),
  workshop: zText(120),
  due_at: zOptDate("Prazo previsto"),
  odometer_km: zOptNumber("Hodômetro", { max: 99_999_999 }),
});
const woCreateSchema = woBaseSchema.extend({ vehicle_id: zUuid("o veículo") });

function woRow(d: z.infer<typeof woBaseSchema>) {
  return {
    type: d.type,
    priority: d.priority,
    problem_description: d.problem_description,
    requested_services: d.requested_services ?? null,
    responsible_id: d.responsible_id ?? null,
    responsible_name: d.responsible_name ?? null,
    workshop: d.workshop ?? null,
    due_at: d.due_at ?? null,
    odometer_km: d.odometer_km ?? null,
  };
}

export async function createWorkOrder(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = woCreateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data: v } = await supabase.from("vehicles").select("id, odometer_km").eq("id", parsed.data.vehicle_id).maybeSingle();
    if (!v) return { ok: false, errors: { vehicle_id: ["Veículo não encontrado"] }, values };
    const row = woRow(parsed.data);
    const { data, error } = await supabase
      .from("work_orders")
      .insert({
        ...row,
        odometer_km: row.odometer_km ?? Number(v.odometer_km),
        number: 0,
        vehicle_id: v.id,
        source: "manual",
        company_id: session.company.id,
      })
      .select("id, number")
      .single();
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    revalidatePath(`/app/veiculos/${v.id}`);
    return { ok: true, message: `OS #${data.number} aberta.`, redirectTo: `/app/manutencao/os/${data.id}` };
  });
}

export async function updateWorkOrder(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const values = valuesOf(fd);
    const raw = formToObject(fd);
    const parsed = woBaseSchema
      .extend({ solution_notes: zText(4000), invoice_number: zText(60) })
      .safeParse(raw);
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data: wo } = await supabase.from("work_orders").select("status").eq("id", id).maybeSingle();
    if (!wo) return { ok: false, message: "OS não encontrada." };
    const row: Record<string, unknown> = woRow(parsed.data);
    if (wo.status === "completed") {
      // Na OS concluída o hodômetro é o de conclusão (já registrado); não é alterado aqui.
      delete row.odometer_km;
      row.solution_notes = parsed.data.solution_notes ?? null;
      row.invoice_number = parsed.data.invoice_number ?? null;
    }
    const { error } = await supabase.from("work_orders").update(row).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await refreshAlerts(supabase);
    revalidateMaintenance(id);
    return { ok: true, message: "OS atualizada.", redirectTo: `/app/manutencao/os/${id}` };
  });
}

async function getWo(supabase: Supa, id: string) {
  const { data } = await supabase
    .from("work_orders")
    .select("id, number, status, vehicle_id, odometer_km, opened_at, started_at, solution_notes")
    .eq("id", id)
    .maybeSingle();
  return data;
}

async function setStatus(id: string, from: string[], patch: Record<string, unknown>, message: string): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const wo = await getWo(supabase, id);
    if (!wo) return { ok: false, message: "OS não encontrada." };
    if (!from.includes(wo.status)) return { ok: false, message: "A OS mudou de situação. Atualize a página." };
    const finalPatch = { ...patch };
    if (patch.status === "in_progress" && !wo.started_at) finalPatch.started_at = new Date().toISOString();
    const { error } = await supabase.from("work_orders").update(finalPatch).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await refreshAlerts(supabase);
    revalidateMaintenance(id);
    revalidatePath(`/app/veiculos/${wo.vehicle_id}`);
    return { ok: true, message };
  });
}

export async function startWorkOrder(id: string) {
  return setStatus(id, ["open", "waiting_parts"], { status: "in_progress" }, "Execução iniciada.");
}
export async function waitPartsWorkOrder(id: string) {
  return setStatus(id, ["open", "in_progress"], { status: "waiting_parts" }, "OS aguardando peças.");
}
export async function resumeWorkOrder(id: string) {
  return setStatus(id, ["waiting_parts"], { status: "in_progress" }, "Execução retomada.");
}
export async function reopenWorkOrder(id: string) {
  return setStatus(id, ["completed", "cancelled"], { status: "open", completed_at: null }, "OS reaberta.");
}

const completeSchema = z.object({
  completed_at: zDate("Data de conclusão"),
  odometer_km: zNumber("Hodômetro", { max: 99_999_999 }),
  solution_notes: zText(4000),
  invoice_number: zText(60),
});

export async function completeWorkOrder(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const values = valuesOf(fd);
    const raw = formToObject(fd);
    if (raw.odometer_km === undefined) return { ok: false, errors: { odometer_km: ["Hodômetro é obrigatório"] }, values };
    const parsed = completeSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const wo = await getWo(supabase, id);
    if (!wo) return { ok: false, message: "OS não encontrada." };
    if (!(WO_OPEN_STATUSES as readonly string[]).includes(wo.status)) return { ok: false, message: "Esta OS não está em aberto." };
    const { count } = await supabase.from("work_order_services").select("id", { count: "exact", head: true }).eq("work_order_id", id);
    if (!count) return { ok: false, message: "Adicione ao menos um serviço executado antes de concluir a OS.", values };
    const openKm = wo.odometer_km === null ? null : Number(wo.odometer_km);
    if (openKm !== null && d.odometer_km < openKm)
      return { ok: false, errors: { odometer_km: [`Informe um valor maior ou igual ao da abertura (${openKm.toLocaleString("pt-BR")} km)`] }, values };
    const openedDate = new Date(wo.opened_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    if (d.completed_at < openedDate) return { ok: false, errors: { completed_at: ["A conclusão não pode ser anterior à abertura"] }, values };
    if (d.completed_at > todayISO()) return { ok: false, errors: { completed_at: ["A data de conclusão não pode ser futura"] }, values };

    await supabase.from("work_order_services").update({ done: true }).eq("work_order_id", id);
    const { error } = await supabase
      .from("work_orders")
      .update({
        status: "completed",
        completed_at: dateTimeOf(d.completed_at),
        odometer_km: d.odometer_km,
        solution_notes: d.solution_notes ?? null,
        invoice_number: d.invoice_number ?? null,
      })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await refreshAlerts(supabase);
    revalidateMaintenance(id);
    revalidatePath(`/app/veiculos/${wo.vehicle_id}`);
    return { ok: true, message: `OS #${wo.number} concluída.` };
  });
}

export async function cancelWorkOrder(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = z.object({ reason: zRequired("Motivo do cancelamento", 1000) }).safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const wo = await getWo(supabase, id);
    if (!wo) return { ok: false, message: "OS não encontrada." };
    if (!(WO_OPEN_STATUSES as readonly string[]).includes(wo.status)) return { ok: false, message: "Esta OS não está em aberto." };
    const note = `Cancelada em ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}: ${parsed.data.reason}`;
    const { error } = await supabase
      .from("work_orders")
      .update({ status: "cancelled", solution_notes: wo.solution_notes ? `${wo.solution_notes}\n${note}` : note })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await refreshAlerts(supabase);
    revalidateMaintenance(id);
    revalidatePath(`/app/veiculos/${wo.vehicle_id}`);
    return { ok: true, message: `OS #${wo.number} cancelada.` };
  });
}

export async function deleteWorkOrder(id: string): Promise<ActionState> {
  return withPermission("maintenance", "delete", async () => {
    const supabase = await createClient();
    const wo = await getWo(supabase, id);
    if (!wo) return { ok: false, message: "OS não encontrada." };
    if (!["open", "cancelled"].includes(wo.status)) return { ok: false, message: "Só é possível excluir OS abertas ou canceladas." };
    // Cancela antes de excluir para que o gatilho devolva o veículo ao status Ativo.
    if (wo.status === "open") {
      const { error: e1 } = await supabase.from("work_orders").update({ status: "cancelled" }).eq("id", id);
      if (e1) return { ok: false, message: dbErrorMessage(e1) };
    }
    const { error } = await supabase.from("work_orders").delete().eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    revalidatePath(`/app/veiculos/${wo.vehicle_id}`);
    return { ok: true, message: `OS #${wo.number} excluída.`, redirectTo: "/app/manutencao" };
  });
}

const otherCostSchema = z.object({ other_cost: zNumber("Outros custos", { max: 99_999_999 }).default(0) });

export async function updateOtherCost(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = otherCostSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { error } = await supabase.from("work_orders").update({ other_cost: parsed.data.other_cost }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidateMaintenance(id);
    return { ok: true, message: "Outros custos atualizados." };
  });
}

// ---------------- Itens da OS (serviços e peças) ----------------
async function assertEditable(supabase: Supa, woId: string) {
  const wo = await getWo(supabase, woId);
  if (!wo) return { error: "OS não encontrada." as const, wo: null };
  if (!(WO_OPEN_STATUSES as readonly string[]).includes(wo.status))
    return { error: "OS concluída ou cancelada. Reabra a OS para alterar os itens." as const, wo };
  return { error: null, wo };
}

async function syncLaborCost(supabase: Supa, woId: string) {
  const { data } = await supabase.from("work_order_services").select("cost").eq("work_order_id", woId);
  const total = (data ?? []).reduce((a, s) => a + Number(s.cost), 0);
  await supabase.from("work_orders").update({ labor_cost: Math.round(total * 100) / 100 }).eq("id", woId);
}

const serviceItemSchema = z.object({
  service_id: zOptUuid("Serviço do catálogo"),
  description: zRequired("Descrição do serviço", 300),
  category: z.enum(MAINTENANCE_CATEGORIES, { error: "Selecione a categoria" }),
  cost: zNumber("Custo", { max: 99_999_999 }).default(0),
  plan_id: zOptUuid("Plano preventivo"),
  done: zBool,
});

export async function saveWorkOrderService(woId: string, itemId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async (session) => {
    const values = valuesOf(fd);
    const parsed = serviceItemSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const supabase = await createClient();
    const { error: e0, wo } = await assertEditable(supabase, woId);
    if (e0 || !wo) return { ok: false, message: e0 ?? "OS não encontrada.", values };
    if (d.plan_id) {
      const { data: plan } = await supabase.from("maintenance_plans").select("vehicle_id").eq("id", d.plan_id).maybeSingle();
      if (!plan || plan.vehicle_id !== wo.vehicle_id) return { ok: false, errors: { plan_id: ["O plano deve ser do mesmo veículo da OS"] }, values };
    }
    const row = {
      service_id: d.service_id ?? null,
      description: d.description,
      category: d.category,
      cost: d.cost,
      plan_id: d.plan_id ?? null,
      done: d.done,
    };
    const { error } = itemId
      ? await supabase.from("work_order_services").update(row).eq("id", itemId).eq("work_order_id", woId)
      : await supabase.from("work_order_services").insert({ ...row, work_order_id: woId, company_id: session.company.id });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await syncLaborCost(supabase, woId);
    revalidateMaintenance(woId);
    return { ok: true, message: itemId ? "Serviço atualizado." : "Serviço adicionado." };
  });
}

export async function toggleWorkOrderServiceDone(woId: string, itemId: string, done: boolean): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const { error: e0 } = await assertEditable(supabase, woId);
    if (e0) return { ok: false, message: e0 };
    const { error } = await supabase.from("work_order_services").update({ done }).eq("id", itemId).eq("work_order_id", woId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidateMaintenance(woId);
    return { ok: true, message: done ? "Serviço marcado como feito." : "Serviço marcado como pendente." };
  });
}

export async function deleteWorkOrderService(woId: string, itemId: string): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const { error: e0 } = await assertEditable(supabase, woId);
    if (e0) return { ok: false, message: e0 };
    const { error } = await supabase.from("work_order_services").delete().eq("id", itemId).eq("work_order_id", woId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await syncLaborCost(supabase, woId);
    revalidateMaintenance(woId);
    return { ok: true, message: "Serviço removido." };
  });
}

const partSchema = z.object({
  name: zRequired("Peça", 200),
  part_number: zText(60),
  quantity: zNumber("Quantidade", { min: 0.01, max: 99_999 }),
  unit_cost: zNumber("Valor unitário", { max: 9_999_999 }).default(0),
});

export async function saveWorkOrderPart(woId: string, itemId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "edit", async (session) => {
    const values = valuesOf(fd);
    const raw = formToObject(fd);
    if (raw.quantity === undefined) return { ok: false, errors: { quantity: ["Quantidade é obrigatória"] }, values };
    const parsed = partSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { error: e0 } = await assertEditable(supabase, woId);
    if (e0) return { ok: false, message: e0, values };
    const row = { ...parsed.data, part_number: parsed.data.part_number ?? null };
    const { error } = itemId
      ? await supabase.from("work_order_parts").update(row).eq("id", itemId).eq("work_order_id", woId)
      : await supabase.from("work_order_parts").insert({ ...row, work_order_id: woId, company_id: session.company.id });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidateMaintenance(woId);
    return { ok: true, message: itemId ? "Peça atualizada." : "Peça adicionada." };
  });
}

export async function deleteWorkOrderPart(woId: string, itemId: string): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const { error: e0 } = await assertEditable(supabase, woId);
    if (e0) return { ok: false, message: e0 };
    const { error } = await supabase.from("work_order_parts").delete().eq("id", itemId).eq("work_order_id", woId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidateMaintenance(woId);
    return { ok: true, message: "Peça removida." };
  });
}

// =====================================================================
// Planos preventivos
// =====================================================================
const planSchema = z.object({
  vehicle_id: zUuid("o veículo"),
  service_id: zOptUuid("Serviço do catálogo"),
  name: zRequired("Nome do serviço", 200),
  category: z.enum(MAINTENANCE_CATEGORIES, { error: "Selecione a categoria" }),
  interval_km: zOptNumber("Intervalo em km", { min: 1, max: 9_999_999 }),
  interval_days: zOptNumber("Intervalo em dias", { min: 1, max: 3650 }),
  last_done_km: zOptNumber("Km da última execução", { max: 99_999_999 }),
  last_done_at: zOptDate("Data da última execução"),
  alert_before_km: zNumber("Antecedência em km", { max: 999_999 }).default(1000),
  alert_before_days: zNumber("Antecedência em dias", { max: 365 }).default(15),
});

export async function savePlan(planId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", planId ? "edit" : "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = planSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    if (d.interval_km === undefined && d.interval_days === undefined)
      return { ok: false, errors: { interval_km: ["Informe o intervalo em km e/ou em dias"], interval_days: ["Informe o intervalo em km e/ou em dias"] }, values };
    if (d.last_done_at && d.last_done_at > todayISO())
      return { ok: false, errors: { last_done_at: ["A data da última execução não pode ser futura"] }, values };
    const supabase = await createClient();
    const { data: v } = await supabase.from("vehicles").select("odometer_km").eq("id", d.vehicle_id).maybeSingle();
    if (!v) return { ok: false, errors: { vehicle_id: ["Veículo não encontrado"] }, values };
    if (d.last_done_km !== undefined && d.last_done_km > Number(v.odometer_km))
      return { ok: false, errors: { last_done_km: [`Não pode ser maior que o km atual do veículo (${Number(v.odometer_km).toLocaleString("pt-BR")} km)`] }, values };
    const row = {
      vehicle_id: d.vehicle_id,
      service_id: d.service_id ?? null,
      name: d.name,
      category: d.category,
      interval_km: d.interval_km ?? null,
      interval_days: d.interval_days ?? null,
      last_done_km: d.last_done_km ?? null,
      last_done_at: d.last_done_at ?? null,
      alert_before_km: d.alert_before_km,
      alert_before_days: d.alert_before_days,
    };
    const { error } = planId
      ? await supabase.from("maintenance_plans").update(row).eq("id", planId)
      : await supabase.from("maintenance_plans").insert({ ...row, company_id: session.company.id });
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    return { ok: true, message: planId ? "Plano atualizado." : "Plano preventivo cadastrado." };
  });
}

export async function setPlanActive(planId: string, active: boolean): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("maintenance_plans").update({ active }).eq("id", planId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    return { ok: true, message: active ? "Plano ativado." : "Plano desativado." };
  });
}

export async function deletePlan(planId: string): Promise<ActionState> {
  return withPermission("maintenance", "delete", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("maintenance_plans").delete().eq("id", planId);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    return { ok: true, message: "Plano excluído." };
  });
}

export async function generateWorkOrderFromPlan(planId: string): Promise<ActionState> {
  return withPermission("maintenance", "create", async (session) => {
    const supabase = await createClient();
    const { data: plan } = await supabase.from("maintenance_plan_status").select("*").eq("id", planId).maybeSingle();
    if (!plan) return { ok: false, message: "Plano não encontrado ou inativo." };
    let cost = 0;
    if (plan.service_id) {
      const { data: svc } = await supabase.from("service_catalog").select("estimated_cost").eq("id", plan.service_id).maybeSingle();
      cost = Number(svc?.estimated_cost ?? 0);
    }
    const dueKm = plan.next_due_km ? ` · prevista aos ${Number(plan.next_due_km).toLocaleString("pt-BR")} km` : "";
    const { data: wo, error } = await supabase
      .from("work_orders")
      .insert({
        company_id: session.company.id,
        number: 0,
        vehicle_id: plan.vehicle_id,
        type: "preventive",
        priority: plan.due_status === "overdue" ? "high" : "medium",
        problem_description: `Manutenção preventiva: ${plan.name}${dueKm}`,
        requested_services: plan.name,
        odometer_km: Number(plan.current_km),
        source: "plan",
        labor_cost: cost,
      })
      .select("id, number")
      .single();
    if (error) return { ok: false, message: dbErrorMessage(error) };
    const { error: e2 } = await supabase.from("work_order_services").insert({
      company_id: session.company.id,
      work_order_id: wo.id,
      plan_id: plan.id,
      service_id: plan.service_id,
      description: plan.name,
      category: plan.category,
      cost,
    });
    if (e2) return { ok: false, message: dbErrorMessage(e2) };
    await refreshAlerts(supabase);
    revalidateMaintenance();
    return { ok: true, message: `OS #${wo.number} gerada a partir do plano.`, redirectTo: `/app/manutencao/os/${wo.id}` };
  });
}

const bulkSchema = z.object({
  service_id: zUuid("o serviço do catálogo"),
  vehicles: z.array(z.uuid()).min(1, "Selecione ao menos um veículo").max(500).optional(),
  interval_km: zOptNumber("Intervalo em km", { min: 1, max: 9_999_999 }),
  interval_days: zOptNumber("Intervalo em dias", { min: 1, max: 3650 }),
  use_current: zBool,
  alert_before_km: zNumber("Antecedência em km", { max: 999_999 }).default(1000),
  alert_before_days: zNumber("Antecedência em dias", { max: 365 }).default(15),
});

export async function applyServiceToVehicles(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = bulkSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    if (!d.vehicles?.length) return { ok: false, errors: { vehicles: ["Selecione ao menos um veículo"] }, values };
    const supabase = await createClient();
    const { data: svc } = await supabase.from("service_catalog").select("*").eq("id", d.service_id).maybeSingle();
    if (!svc) return { ok: false, errors: { service_id: ["Serviço não encontrado"] }, values };
    const intervalKm = d.interval_km ?? (svc.default_interval_km ? Number(svc.default_interval_km) : null);
    const intervalDays = d.interval_days ?? svc.default_interval_days ?? null;
    if (!intervalKm && !intervalDays)
      return { ok: false, errors: { interval_km: ["Informe o intervalo em km e/ou em dias"] }, values };
    const [{ data: vehicles }, { data: existing }] = await Promise.all([
      supabase.from("vehicles").select("id, odometer_km").in("id", d.vehicles),
      supabase.from("maintenance_plans").select("vehicle_id").eq("service_id", svc.id).eq("active", true).in("vehicle_id", d.vehicles),
    ]);
    const skip = new Set((existing ?? []).map((p) => p.vehicle_id));
    const rows = (vehicles ?? [])
      .filter((v) => !skip.has(v.id))
      .map((v) => ({
        company_id: session.company.id,
        vehicle_id: v.id,
        service_id: svc.id,
        name: svc.name,
        category: svc.category,
        interval_km: intervalKm,
        interval_days: intervalDays,
        last_done_km: d.use_current ? Number(v.odometer_km) : null,
        last_done_at: d.use_current ? todayISO() : null,
        alert_before_km: d.alert_before_km,
        alert_before_days: d.alert_before_days,
      }));
    if (rows.length) {
      const { error } = await supabase.from("maintenance_plans").insert(rows);
      if (error) return { ok: false, message: dbErrorMessage(error), values };
    }
    await refreshAlerts(supabase);
    revalidateMaintenance();
    const skipped = skip.size ? ` ${skip.size} veículo(s) já tinham este plano e foram ignorados.` : "";
    return { ok: true, message: `${rows.length} plano(s) criado(s).${skipped}` };
  });
}

// =====================================================================
// Catálogo de serviços
// =====================================================================
const catalogSchema = z.object({
  name: zRequired("Nome", 200),
  category: z.enum(MAINTENANCE_CATEGORIES, { error: "Selecione a categoria" }),
  default_interval_km: zOptNumber("Intervalo padrão em km", { min: 1, max: 9_999_999 }),
  default_interval_days: zOptNumber("Intervalo padrão em dias", { min: 1, max: 3650 }),
  estimated_cost: zOptNumber("Custo estimado", { max: 99_999_999 }),
  active: zBool,
});

export async function saveCatalogService(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("maintenance", id ? "edit" : "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = catalogSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const d = parsed.data;
    const row = {
      name: d.name,
      category: d.category,
      default_interval_km: d.default_interval_km ?? null,
      default_interval_days: d.default_interval_days ?? null,
      estimated_cost: d.estimated_cost ?? null,
      active: d.active,
    };
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("service_catalog").update(row).eq("id", id)
      : await supabase.from("service_catalog").insert({ ...row, company_id: session.company.id });
    if (error) {
      if (error.code === "23505") return { ok: false, errors: { name: ["Já existe um serviço com este nome"] }, values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    revalidatePath("/app/manutencao/servicos");
    return { ok: true, message: id ? "Serviço atualizado." : "Serviço cadastrado." };
  });
}

export async function setCatalogServiceActive(id: string, active: boolean): Promise<ActionState> {
  return withPermission("maintenance", "edit", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("service_catalog").update({ active }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/manutencao/servicos");
    return { ok: true, message: active ? "Serviço ativado." : "Serviço desativado." };
  });
}

export async function deleteCatalogService(id: string): Promise<ActionState> {
  return withPermission("maintenance", "delete", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("service_catalog").delete().eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/manutencao/servicos");
    return { ok: true, message: "Serviço excluído do catálogo." };
  });
}

export async function seedDefaultCatalog(): Promise<ActionState> {
  return withPermission("maintenance", "create", async (session) => {
    const supabase = await createClient();
    const rows = DEFAULT_CATALOG.map((s) => ({
      company_id: session.company.id,
      name: s.name,
      category: s.category,
      default_interval_km: s.km,
      default_interval_days: s.days,
      estimated_cost: null,
      active: true,
    }));
    const { error } = await supabase.from("service_catalog").upsert(rows, { onConflict: "company_id,name", ignoreDuplicates: true });
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/manutencao/servicos");
    return { ok: true, message: `Catálogo padrão carregado (${rows.length} serviços). Ajuste intervalos e custos conforme sua operação.` };
  });
}
