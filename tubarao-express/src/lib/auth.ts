import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppAction, AppModule, Company, PermissionMap, Profile } from "@/lib/types";
import { MODULES } from "@/lib/modules";

export interface Session {
  userId: string;
  email: string | null;
  profile: Profile;
  company: Company;
  permissions: PermissionMap;
}

function emptyPermissions(): PermissionMap {
  return Object.fromEntries(
    MODULES.map((m) => [m.key, { view: false, create: false, edit: false, delete: false }]),
  ) as PermissionMap;
}

/** Carrega usuário, perfil, empresa e permissões (memoizado por requisição). */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile || !profile.active) return null;

  const [{ data: company }, { data: perms }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", profile.company_id).single(),
    supabase.from("role_permissions").select("*").eq("company_id", profile.company_id).eq("role", profile.role),
  ]);
  if (!company) return null;

  const permissions = emptyPermissions();
  for (const p of perms ?? []) {
    permissions[p.module as AppModule] = {
      view: p.can_view,
      create: p.can_create,
      edit: p.can_edit,
      delete: p.can_delete,
    };
  }
  return { userId: user.id, email: user.email ?? null, profile, company, permissions };
});

/** Usuário autenticado sem perfil (precisa concluir cadastro da empresa). */
export const getAuthUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    const user = await getAuthUser();
    if (user) redirect("/onboarding");
    redirect("/login");
  }
  return session;
}

export function can(session: Session, module: AppModule, action: AppAction = "view") {
  return session.permissions[module]?.[action] ?? false;
}

/** Garante permissão em páginas; redireciona para tela de acesso negado. */
export async function requirePermission(module: AppModule, action: AppAction = "view") {
  const session = await requireSession();
  if (!can(session, module, action)) redirect("/app/sem-permissao");
  return session;
}
