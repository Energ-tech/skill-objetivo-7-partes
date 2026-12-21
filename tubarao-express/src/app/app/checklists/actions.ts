"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, formToObject, valuesOf, withPermission, zBool, zRequired, zodErrors } from "@/lib/actions";
import type { ActionState } from "@/lib/types";
import type { TemplateItem } from "./shared";

const VEHICLE_TYPES = ["truck", "tractor", "trailer", "semi_trailer", "implement", "utility", "car", "bus", "motorcycle", "other"] as const;
const KINDS = ["departure", "return", "custom"] as const;

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  section: z.string().trim().min(1, "Toda pergunta precisa de uma seção").max(80, "Seção com no máximo 80 caracteres"),
  label: z.string().trim().min(1, "Há itens sem descrição").max(200, "Item com no máximo 200 caracteres"),
  required: z.boolean(),
  critical: z.boolean(),
});

const itemsField = z
  .string({ error: "Adicione ao menos um item" })
  .transform((s, ctx) => {
    try {
      return JSON.parse(s) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Itens em formato inválido" });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(itemSchema, { error: "Itens em formato inválido" })
      .min(1, "Adicione ao menos um item ao checklist")
      .max(200, "Máximo de 200 itens por modelo")
      .refine((arr) => new Set(arr.map((i) => i.id)).size === arr.length, "Itens com identificador repetido"),
  );

const templateSchema = z.object({
  name: zRequired("Nome", 120),
  kind: z.enum(KINDS, { error: "Selecione o tipo" }),
  vehicle_types: z.array(z.enum(VEHICLE_TYPES, { error: "Tipo de veículo inválido" })).default([]),
  active: zBool,
  items: itemsField,
});

function sameItems(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function createTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("checklists", "create", async (session) => {
    const values = valuesOf(fd);
    const parsed = templateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("checklist_templates")
      .insert({ ...parsed.data, company_id: session.company.id, version: 1 })
      .select("id")
      .single();
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidatePath("/app/checklists/modelos");
    return { ok: true, message: "Modelo de checklist criado.", redirectTo: `/app/checklists/modelos/${data.id}` };
  });
}

export async function updateTemplate(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("checklists", "edit", async () => {
    const values = valuesOf(fd);
    const parsed = templateSchema.safeParse(formToObject(fd));
    if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error), values };
    const supabase = await createClient();
    const { data: current } = await supabase.from("checklist_templates").select("items, version").eq("id", id).maybeSingle();
    if (!current) return { ok: false, message: "Modelo não encontrado." };
    const itemsChanged = !sameItems(current.items, parsed.data.items);
    const version = itemsChanged ? Number(current.version) + 1 : Number(current.version);
    const { error } = await supabase
      .from("checklist_templates")
      .update({ ...parsed.data, version })
      .eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error), values };
    revalidatePath("/app/checklists/modelos");
    revalidatePath(`/app/checklists/modelos/${id}`);
    return {
      ok: true,
      message: itemsChanged ? `Modelo atualizado (versão ${version}).` : "Modelo atualizado.",
      redirectTo: "/app/checklists/modelos",
    };
  });
}

export async function toggleTemplate(id: string, active: boolean): Promise<ActionState> {
  return withPermission("checklists", "edit", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("checklist_templates").update({ active }).eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/checklists/modelos");
    return { ok: true, message: active ? "Modelo ativado." : "Modelo desativado." };
  });
}

export async function deleteTemplate(id: string): Promise<ActionState> {
  return withPermission("checklists", "delete", async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("checklist_templates").delete().eq("id", id);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/checklists/modelos");
    return { ok: true, message: "Modelo excluído. Os checklists já realizados foram mantidos.", redirectTo: "/app/checklists/modelos" };
  });
}

// ---------------- Modelos padrão ----------------
type Def = [section: string, label: string, critical?: boolean];

const DEFAULT_ITEMS: Def[] = [
  ["Pneus", "Calibragem dos pneus", true],
  ["Pneus", "Sulco dos pneus dentro do limite (mín. 1,6 mm)", true],
  ["Pneus", "Pneus sem cortes, bolhas ou avarias", true],
  ["Pneus", "Estepe em condições de uso"],
  ["Iluminação", "Faróis (baixo e alto)"],
  ["Iluminação", "Lanternas dianteiras e traseiras"],
  ["Iluminação", "Setas e pisca-alerta"],
  ["Iluminação", "Luz de freio", true],
  ["Iluminação", "Luz de ré"],
  ["Freios", "Pedal de freio firme e eficiente", true],
  ["Freios", "Freio de estacionamento", true],
  ["Freios", "Sistema de ar sem vazamentos / pressão normal", true],
  ["Documentação", "CRLV do veículo"],
  ["Documentação", "CNH do motorista válida"],
  ["Documentação", "Registro ANTT / RNTRC"],
  ["Documentação", "Tacógrafo / disco do dia"],
  ["Equipamentos obrigatórios", "Extintor de incêndio (carga e validade)"],
  ["Equipamentos obrigatórios", "Triângulo de sinalização"],
  ["Equipamentos obrigatórios", "Macaco"],
  ["Equipamentos obrigatórios", "Chave de roda"],
  ["Equipamentos obrigatórios", "Cintos de segurança"],
  ["Cabine e geral", "Painel sem luzes de alerta"],
  ["Cabine e geral", "Retrovisores"],
  ["Cabine e geral", "Para-brisa sem trincas"],
  ["Cabine e geral", "Limpadores de para-brisa"],
  ["Cabine e geral", "Nível de óleo do motor"],
  ["Cabine e geral", "Nível de água / arrefecimento"],
  ["Cabine e geral", "Sem vazamentos aparentes"],
  ["Cabine e geral", "Limpeza e organização da cabine"],
];

function defaultItems(): TemplateItem[] {
  return DEFAULT_ITEMS.map(([section, label, critical], i) => ({
    id: `i${String(i + 1).padStart(2, "0")}`,
    section,
    label,
    required: true,
    critical: !!critical,
  }));
}

export async function createDefaultTemplates(): Promise<ActionState> {
  return withPermission("checklists", "create", async (session) => {
    const supabase = await createClient();
    const { count } = await supabase.from("checklist_templates").select("id", { count: "exact", head: true });
    if ((count ?? 0) > 0) return { ok: false, message: "A empresa já possui modelos cadastrados." };
    const { error } = await supabase.from("checklist_templates").insert([
      { company_id: session.company.id, name: "Checklist de saída", kind: "departure", items: defaultItems(), active: true, version: 1 },
      { company_id: session.company.id, name: "Checklist de retorno", kind: "return", items: defaultItems(), active: true, version: 1 },
    ]);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app/checklists/modelos");
    return { ok: true, message: "Modelos padrão de saída e retorno criados." };
  });
}
