"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { dbErrorMessage } from "@/lib/actions";
import type { ActionState } from "@/lib/types";

const ENTITY_TYPES = ["vehicle", "vehicle_document", "tire", "fine", "work_order", "checklist", "fuel_entry", "driver"] as const;

const schema = z.object({
  entity_type: z.enum(ENTITY_TYPES),
  entity_id: z.uuid(),
  category: z.string().max(60).optional(),
  bucket: z.enum(["documents", "photos"]),
  path: z.string().min(3).max(500),
  file_name: z.string().min(1).max(250),
  mime_type: z.string().max(120).optional(),
  size_bytes: z.number().int().nonnegative().max(15 * 1024 * 1024),
});

/** Registra no banco um arquivo já enviado ao Storage pelo navegador. */
export async function registerAttachment(input: z.input<typeof schema>, revalidate?: string): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sessão expirada." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Arquivo inválido." };
  if (!parsed.data.path.startsWith(`${session.company.id}/`)) return { ok: false, message: "Caminho de arquivo inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("attachments").insert({
    ...parsed.data,
    company_id: session.company.id,
    uploaded_by: session.userId,
  });
  if (error) {
    await supabase.storage.from(parsed.data.bucket).remove([parsed.data.path]);
    return { ok: false, message: dbErrorMessage(error) };
  }
  if (revalidate) revalidatePath(revalidate);
  return { ok: true, message: "Arquivo anexado." };
}

export async function deleteAttachment(id: string, revalidate?: string): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sessão expirada." };
  const supabase = await createClient();
  const { data: att } = await supabase.from("attachments").select("id, bucket, path").eq("id", id).single();
  if (!att) return { ok: false, message: "Anexo não encontrado." };
  const { error } = await supabase.from("attachments").delete().eq("id", id);
  if (error) return { ok: false, message: dbErrorMessage(error) };
  await supabase.storage.from(att.bucket).remove([att.path]);
  if (revalidate) revalidatePath(revalidate);
  return { ok: true, message: "Anexo removido." };
}
