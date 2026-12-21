import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MODULES, ROLES } from "@/lib/modules";
import { cn } from "@/lib/format";
import type { AppModule, AppRole, PermissionMap } from "@/lib/types";
import { restoreDefaultPermissions } from "./actions";
import { PermissionMatrix } from "./matrix";

export const metadata: Metadata = { title: "Permissões" };

export default async function PermissionsPage({ searchParams }: PageProps<"/app/configuracoes/permissoes">) {
  const session = await requirePermission("users");
  const sp = await searchParams;
  const role = (ROLES.find((r) => r.key === sp.perfil)?.key ?? "fleet_manager") as AppRole;
  const roleInfo = ROLES.find((r) => r.key === role)!;
  const isAdmin = session.profile.role === "admin";

  const supabase = await createClient();
  const [{ data }, { data: counts }] = await Promise.all([
    supabase.from("role_permissions").select("*").eq("company_id", session.company.id).eq("role", role),
    supabase.from("profiles").select("role").eq("active", true),
  ]);
  const perms = Object.fromEntries(MODULES.map((m) => [m.key, { view: false, create: false, edit: false, delete: false }])) as PermissionMap;
  for (const p of data ?? []) perms[p.module as AppModule] = { view: p.can_view, create: p.can_create, edit: p.can_edit, delete: p.can_delete };
  const usersIn = (r: string) => (counts ?? []).filter((c) => c.role === r).length;

  return (
    <>
      <PageHeader
        title="Permissões"
        description="Defina o que cada perfil pode visualizar, cadastrar, editar e excluir em cada módulo. As regras valem no sistema e no banco de dados."
        breadcrumbs={[{ label: "Configurações", href: "/app/configuracoes" }, { label: "Permissões" }]}
      />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <nav className="card h-fit divide-y divide-ink-100 overflow-hidden" aria-label="Perfis">
          {ROLES.map((r) => (
            <Link
              key={r.key}
              href={`/app/configuracoes/permissoes?perfil=${r.key}`}
              scroll={false}
              className={cn("block border-l-2 px-4 py-3 transition-colors", r.key === role ? "border-brand-600 bg-brand-50/40" : "border-transparent hover:bg-ink-50")}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink-900">{r.label}</span>
                <span className="rounded-full bg-ink-100 px-1.5 text-[11px] tabular-nums text-ink-600" title="Usuários ativos">{usersIn(r.key)}</span>
              </span>
              <span className="mt-0.5 block text-xs text-ink-500">{r.description}</span>
            </Link>
          ))}
        </nav>
        <Card>
          <CardHeader
            title={`Perfil: ${roleInfo.label}`}
            description={roleInfo.description}
            actions={
              isAdmin && role !== "admin" && (
                <ConfirmAction
                  action={restoreDefaultPermissions.bind(null, role)}
                  title="Restaurar permissões padrão?"
                  description={`As permissões do perfil ${roleInfo.label} voltarão ao padrão do sistema. Usuários com este perfil serão afetados imediatamente.`}
                  confirmLabel="Restaurar padrão"
                  variant="outline"
                  danger={false}
                >
                  <RotateCcw /> Restaurar padrão
                </ConfirmAction>
              )
            }
          />
          <PermissionMatrix key={`${role}:${JSON.stringify(perms)}`} role={role} initial={perms} editable={isAdmin} />
        </Card>
      </div>
    </>
  );
}
