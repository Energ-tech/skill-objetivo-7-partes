"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, withPermission } from "@/lib/actions";
import { ACTIONS, MODULES } from "@/lib/modules";
import type { ActionState, AppRole } from "@/lib/types";

const EDITABLE = z.enum(["fleet_manager", "finance", "mechanic", "driver", "operator"]);

export async function savePermissions(role: AppRole, _: ActionState, fd: FormData): Promise<ActionState> {
  return withPermission("users", "edit", async (session) => {
    if (session.profile.role !== "admin") return { ok: false, message: "Somente administradores podem alterar permissões." };
    if (!EDITABLE.safeParse(role).success) return { ok: false, message: "O perfil Administrador sempre possui acesso total." };
    const supabase = await createClient();
    const { data: current, error: readErr } = await supabase
      .from("role_permissions")
      .select("module, can_view, can_create, can_edit, can_delete")
      .eq("company_id", session.company.id)
      .eq("role", role);
    if (readErr) return { ok: false, message: dbErrorMessage(readErr) };

    const changes = MODULES.map((m) => {
      const p = Object.fromEntries(ACTIONS.map((a) => [a.key, fd.get(`p.${m.key}.${a.key}`) === "on"])) as Record<string, boolean>;
      if (p.create || p.edit || p.delete) p.view = true; // ação sem visualizar não faz sentido
      return { module: m.key, can_view: p.view, can_create: p.create, can_edit: p.edit, can_delete: p.delete };
    }).filter((n) => {
      const c = current?.find((x) => x.module === n.module);
      return !c || c.can_view !== n.can_view || c.can_create !== n.can_create || c.can_edit !== n.can_edit || c.can_delete !== n.can_delete;
    });
    if (changes.length === 0) return { ok: true, message: "Nenhuma alteração para salvar." };

    const results = await Promise.all(
      changes.map(({ module, ...vals }) =>
        supabase.from("role_permissions").update(vals).eq("company_id", session.company.id).eq("role", role).eq("module", module).select("module"),
      ),
    );
    const failed = results.find((r) => r.error || !r.data?.length);
    if (failed) return { ok: false, message: failed.error ? dbErrorMessage(failed.error) : "Você não tem permissão para realizar esta ação." };
    revalidatePath("/app", "layout");
    return { ok: true, message: `Permissões salvas (${changes.length} módulo(s) alterado(s)).` };
  });
}

export async function restoreDefaultPermissions(role: AppRole): Promise<ActionState> {
  return withPermission("users", "edit", async (session) => {
    if (session.profile.role !== "admin") return { ok: false, message: "Somente administradores podem alterar permissões." };
    if (!EDITABLE.safeParse(role).success) return { ok: false, message: "O perfil Administrador sempre possui acesso total." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("reset_role_permissions", { p_role: role });
    if (error) return { ok: false, message: dbErrorMessage(error) };
    revalidatePath("/app", "layout");
    return { ok: true, message: "Permissões padrão restauradas." };
  });
}
