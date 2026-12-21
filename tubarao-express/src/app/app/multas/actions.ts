"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  dbErrorMessage, formToObject, valuesOf, withPermission, zodErrors,
  zDate, zNumber, zOptDate, zOptNumber, zOptUuid, zRequired, zText, zUuid,
} from "@/lib/actions";
import { fromLocalInput, normalizePlate, todayISO } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import { PAYMENT_METHODS, UFS } from "./constants";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const SEVERITIES = ["leve", "media", "grave", "gravissima"] as const;
const INDICATION = ["not_required", "pending", "indicated", "rejected"] as const;

const fineSchema = z.object({
  vehicle_id: zOptUuid("Veículo"),
  plate: z
    .string()
    .optional()
    .transform((v) => (v ? normalizePlate(v) : undefined))
    .refine((p) => !p || /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p), "Placa inválida (ex.: ABC1D23 ou ABC1234)"),
  driver_id: zOptUuid("Condutor"),
  ait_number: z
    .string({ error: "Nº do auto de infração é obrigatório" })
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .pipe(z.string().min(3, "Nº do auto de infração inválido").max(40, "Máximo de 40 caracteres")),
  authority: zRequired("Órgão autuador", 80),
  infraction_code: zText(20),
  description: z.string({ error: "Informe a descrição da infração" }).min(1, "Informe a descrição da infração").max(500, "Máximo de 500 caracteres"),
  location: zText(200),
  city: zText(100),
  state: z.enum(UFS as [string, ...string[]], { error: "UF inválida" }).optional(),
  infraction_at: z
    .string({ error: "Data/hora da infração é obrigatória" })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data/hora da infração inválida"),
  severity: z.enum(SEVERITIES, { error: "Selecione a gravidade" }),
  points: zNumber("Pontos", { min: 0, max: 50 }).refine((n) => Number.isInteger(n), "Informe um número inteiro"),
  amount: zNumber("Valor", { min: 0.01, max: 1_000_000 }),
  discount_amount: zOptNumber("Valor com desconto", { min: 0.01, max: 1_000_000 }),
  due_date: zOptDate("Vencimento"),
  indication_deadline: zOptDate("Prazo para indicação"),
  indication_status: z.enum(INDICATION).default("pending"),
  responsible_charge: z.enum(["company", "driver"], { error: "Selecione o responsável" }).default("company"),
  notes: zText(2000),
});

async function buildRow(supabase: SupabaseClient, d: z.infer<typeof fineSchema>) {
  const errors: Record<string, string[]> = {};
  const infractionDate = d.infraction_at.slice(0, 10);
  const infractionIso = fromLocalInput(d.infraction_at);
  if (Number.isNaN(Date.parse(infractionIso))) errors.infraction_at = ["Data/hora da infração inválida"];
  else if (Date.parse(infractionIso) > Date.now() + 5 * 60_000) errors.infraction_at = ["A infração não pode estar no futuro"];
  if (d.due_date && d.due_date < infractionDate) errors.due_date = ["O vencimento não pode ser anterior à data da infração"];
  if (d.indication_deadline && d.indication_deadline < infractionDate)
    errors.indication_deadline = ["O prazo de indicação não pode ser anterior à data da infração"];
  if (d.discount_amount !== undefined && d.discount_amount > d.amount)
    errors.discount_amount = ["O valor com desconto não pode ser maior que o valor da multa"];
  if (d.indication_status === "indicated" && !d.driver_id)
    errors.driver_id = ["Selecione o condutor indicado"];
  if (d.responsible_charge === "driver" && !d.driver_id)
    errors.driver_id = ["Selecione o condutor que arcará com o custo"];

  let plate = d.plate;
  if (d.vehicle_id) {
    const { data: v } = await supabase.from("vehicles").select("plate").eq("id", d.vehicle_id).maybeSingle();
    if (!v) errors.vehicle_id = ["Veículo não encontrado"];
    else plate = v.plate;
  } else if (!plate) {
    errors.plate = ["Informe a placa ou selecione um veículo cadastrado"];
  }
  if (d.driver_id) {
    const { data: dr } = await supabase.from("drivers").select("id").eq("id", d.driver_id).maybeSingle();
    if (!dr) errors.driver_id = ["Condutor não encontrado"];
  }
  if (Object.keys(errors).length) return { errors } as const;

  return {
    row: {
      vehicle_id: d.vehicle_id ?? null,
      plate: plate!,
      driver_id: d.driver_id ?? null,
      ait_number: d.ait_number,
      authority: d.authority,
      infraction_code: d.infraction_code ?? null,
      description: d.description,
      location: d.location ?? null,
      city: d.city ?? null,
      state: d.state ?? null,
      infraction_at: infractionIso,
      severity: d.severity,
      points: d.points,
      amount: d.amount,
      discount_amount: d.discount_amount ?? null,
      due_date: d.due_date ?? null,
      indication_deadline: d.indication_deadline ?? null,
      indication_status: d.indication_status,
      responsible_charge: d.responsible_charge,
      notes: d.notes ?? null,
    },
  } as const;
}

function duplicateError(authority: string) {
  return { ait_number: [`Já existe uma multa com este nº de AIT para o órgão ${authority}`] };
}

async function afterChange(supabase: SupabaseClient, id?: string) {
  await supabase.rpc("refresh_alerts", { p_company: null });
  revalidatePath("/app/multas");
  revalidatePath("/app/multas/financeiro");
  if (id) revalidatePath(`/app/multas/${id}`);
}

export async function createFine(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fines", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = fineSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const built = await buildRow(supabase, parsed.data);
    if ("errors" in built) return { ok: false, errors: built.errors, values };
    const { data, error } = await supabase
      .from("fines")
      .insert({ ...built.row, company_id: session.company.id })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return { ok: false, errors: duplicateError(built.row.authority), values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    await afterChange(supabase, data.id);
    return { ok: true, message: "Multa cadastrada.", redirectTo: `/app/multas/${data.id}` };
  });
}

export async function updateFine(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fines", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = fineSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const built = await buildRow(supabase, parsed.data);
    if ("errors" in built) return { ok: false, errors: built.errors, values };
    const { data, error } = await supabase.from("fines").update(built.row).eq("id", id).select("id");
    if (error) {
      if (error.code === "23505") return { ok: false, errors: duplicateError(built.row.authority), values };
      return { ok: false, message: dbErrorMessage(error), values };
    }
    if (!data?.length) return { ok: false, message: "Multa não encontrada ou sem permissão.", values };
    await afterChange(supabase, id);
    return { ok: true, message: "Multa atualizada.", redirectTo: `/app/multas/${id}` };
  });
}

export async function deleteFine(id: string): Promise<ActionState> {
  return withPermission("fines", "delete", async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.from("fines").delete().eq("id", id).select("id");
    if (error) return { ok: false, message: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, message: "Multa não encontrada ou sem permissão." };
    await afterChange(supabase);
    return { ok: true, message: "Multa excluída.", redirectTo: "/app/multas" };
  });
}

// ---------------- Ações de situação ----------------
async function loadFine(supabase: SupabaseClient, id: string) {
  const { data } = await supabase
    .from("fines")
    .select("id, infraction_at, amount, discount_amount, payment_status, indication_status")
    .eq("id", id)
    .maybeSingle();
  return data;
}

const paymentSchema = z.object({
  paid_at: zDate("Data do pagamento"),
  paid_amount: zNumber("Valor pago", { min: 0.01, max: 1_000_000 }),
  payment_method: z.enum(PAYMENT_METHODS as [string, ...string[]], { error: "Selecione a forma de pagamento" }),
});

export async function registerPayment(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fines", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = paymentSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const fine = await loadFine(supabase, id);
    if (!fine) return { ok: false, message: "Multa não encontrada." };
    if (!["pending", "contested"].includes(fine.payment_status))
      return { ok: false, message: "Só é possível registrar pagamento de multas pendentes ou em recurso." };
    const d = parsed.data;
    if (d.paid_at > todayISO()) return { ok: false, errors: { paid_at: ["A data do pagamento não pode estar no futuro"] }, values };
    const { error } = await supabase
      .from("fines")
      .update({ payment_status: "paid", paid_at: d.paid_at, paid_amount: d.paid_amount, payment_method: d.payment_method })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await afterChange(supabase, id);
    return { ok: true, message: "Pagamento registrado. Anexe o comprovante no bloco de anexos." };
  });
}

const indicateSchema = z.object({ driver_id: zUuid("o condutor") });

export async function indicateDriver(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("fines", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = indicateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const fine = await loadFine(supabase, id);
    if (!fine) return { ok: false, message: "Multa não encontrada." };
    const { data: dr } = await supabase.from("drivers").select("id, name").eq("id", parsed.data.driver_id).maybeSingle();
    if (!dr) return { ok: false, errors: { driver_id: ["Condutor não encontrado"] }, values };
    const { error } = await supabase
      .from("fines")
      .update({ driver_id: dr.id, indication_status: "indicated" })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    await afterChange(supabase, id);
    return { ok: true, message: `Condutor ${dr.name} indicado.` };
  });
}

type StatusChange = "reject_indication" | "contest" | "cancel" | "reopen";

export async function changeFineStatus(id: string, change: StatusChange): Promise<ActionState> {
  return withPermission("fines", "edit", async () => {
    const supabase = await createClient();
    const fine = await loadFine(supabase, id);
    if (!fine) return { ok: false, message: "Multa não encontrada." };
    let patch: Record<string, unknown>;
    let message: string;
    switch (change) {
      case "reject_indication":
        if (fine.indication_status !== "indicated" && fine.indication_status !== "pending")
          return { ok: false, message: "Não há indicação de condutor para recusar." };
        patch = { indication_status: "rejected" };
        message = "Indicação marcada como recusada.";
        break;
      case "contest":
        if (fine.payment_status !== "pending") return { ok: false, message: "Apenas multas pendentes podem entrar em recurso." };
        patch = { payment_status: "contested" };
        message = "Multa marcada como em recurso.";
        break;
      case "cancel":
        if (fine.payment_status === "paid") return { ok: false, message: "Multas pagas não podem ser canceladas. Reabra antes, se necessário." };
        patch = { payment_status: "cancelled" };
        message = "Multa cancelada.";
        break;
      case "reopen":
        if (fine.payment_status === "pending") return { ok: false, message: "A multa já está pendente." };
        patch = { payment_status: "pending", paid_at: null, paid_amount: null, payment_method: null };
        message = "Multa reaberta (pendente).";
        break;
      default:
        return { ok: false, message: "Ação inválida." };
    }
    const { error } = await supabase.from("fines").update(patch).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    await afterChange(supabase, id);
    return { ok: true, message };
  });
}
