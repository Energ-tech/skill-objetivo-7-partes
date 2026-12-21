"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/actions";
import type { ActionState } from "@/lib/types";

// Alertas são visíveis a qualquer usuário autenticado; o RLS filtra por módulo permitido.
async function withSession(fn: () => Promise<ActionState>): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    return { ok: false, message: "Erro inesperado. Tente novamente." };
  }
}

function done(message: string): ActionState {
  revalidatePath("/app", "layout");
  return { ok: true, message };
}

export async function markAlertRead(id: string): Promise<ActionState> {
  return withSession(async () => {
    if (!z.uuid().safeParse(id).success) return { ok: false, message: "Alerta inválido." };
    const supabase = await createClient();
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
    if (error) return { ok: false, message: dbErrorMessage(error) };
    return done("Alerta marcado como lido.");
  });
}

export async function markAllAlertsRead(): Promise<ActionState> {
  return withSession(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .is("resolved_at", null)
      .select("id");
    if (error) return { ok: false, message: dbErrorMessage(error) };
    return done(data.length ? `${data.length} alerta(s) marcado(s) como lido(s).` : "Não há alertas não lidos.");
  });
}

export async function refreshAlertsAction(): Promise<ActionState> {
  return withSession(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("refresh_alerts", { p_company: null });
    if (error) return { ok: false, message: dbErrorMessage(error) };
    return done(`Alertas atualizados (${data ?? 0} condição(ões) ativa(s) verificada(s)).`);
  });
}
