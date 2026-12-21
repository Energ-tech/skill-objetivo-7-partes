import type { Metadata } from "next";
import Link from "next/link";
import { Power, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBranchOptions } from "@/lib/options";
import { ROLES, roleLabel } from "@/lib/modules";
import { fmtDateTime } from "@/lib/format";
import type { AppRole } from "@/lib/types";
import { setUserActive } from "./actions";
import { CreateUserDialog, EditUserDialog, ResetPasswordButton } from "./user-forms";

export const metadata: Metadata = { title: "Usuários" };

type Row = { id: string; full_name: string; email: string | null; phone: string | null; role: AppRole; branch_id: string | null; active: boolean; created_at: string };

export default async function UsersPage({ searchParams }: PageProps<"/app/configuracoes/usuarios">) {
  const session = await requirePermission("users");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const role = typeof sp.perfil === "string" && ROLES.some((r) => r.key === sp.perfil) ? sp.perfil : "";
  const status = sp.status === "ativos" || sp.status === "inativos" ? sp.status : "";

  const supabase = await createClient();
  let query = supabase.from("profiles").select("id, full_name, email, phone, role, branch_id, active, created_at").eq("company_id", session.company.id).order("active", { ascending: false }).order("full_name").limit(500);
  if (q) {
    const safe = q.replace(/[%,()]/g, "");
    query = query.or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%`);
  }
  if (role) query = query.eq("role", role);
  if (status) query = query.eq("active", status === "ativos");

  const [{ data }, branches, allBranches, { data: drivers }] = await Promise.all([
    query,
    getBranchOptions(),
    supabase.from("branches").select("id, name"),
    // Vínculo com motoristas: lido com service role (perfil com acesso a usuários pode não ter acesso a motoristas)
    createAdminClient().from("drivers").select("id, name, profile_id").eq("company_id", session.company.id).not("profile_id", "is", null),
  ]);
  const rows = (data ?? []) as Row[];
  const branchName = (id: string | null) => allBranches.data?.find((b) => b.id === id)?.name ?? "—";
  const driverOf = (id: string) => drivers?.find((d) => d.profile_id === id);
  const isAdmin = session.profile.role === "admin";
  const canCreate = can(session, "users", "create");
  const canEdit = can(session, "users", "edit");
  const roleOpts = ROLES.map((r) => ({ value: r.key, label: r.label }));
  const hasFilters = !!(q || role || status);

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Equipe com acesso ao sistema. O que cada perfil pode fazer é definido em Permissões."
        breadcrumbs={[{ label: "Configurações", href: "/app/configuracoes" }, { label: "Usuários" }]}
        actions={canCreate && <CreateUserDialog roles={roleOpts} branches={branches} canCreateAdmin={isAdmin} />}
      />
      <Card>
        <FilterBar basePath="/app/configuracoes/usuarios" q={q} placeholder="Nome ou e-mail" hasFilters={hasFilters}>
          <FilterSelect name="perfil" value={role} placeholder="Todos os perfis" options={roleOpts} />
          <FilterSelect name="status" value={status} placeholder="Todos os status" options={[{ value: "ativos", label: "Ativos" }, { value: "inativos", label: "Inativos" }]} />
        </FilterBar>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="Nenhum usuário encontrado" description={hasFilters ? "Ajuste os filtros para ver outros usuários." : "Convide a equipe para usar o sistema."} />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Usuário</th>
                <th>Perfil</th>
                <th>Unidade</th>
                <th>Cadastro de motorista</th>
                <th>Status</th>
                {canEdit && <th className="text-right">Ações</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const self = u.id === session.userId;
                const manageable = canEdit && (isAdmin || u.role !== "admin");
                const driver = driverOf(u.id);
                return (
                  <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                    <td>
                      <p className="font-medium text-ink-900">
                        {u.full_name} {self && <span className="text-xs font-normal text-ink-500">(você)</span>}
                      </p>
                      <p className="text-xs text-ink-500">{u.email}</p>
                      <p className="text-[11px] text-ink-400">Desde {fmtDateTime(u.created_at)}</p>
                    </td>
                    <td>
                      <Badge tone={u.role === "admin" ? "brand" : "neutral"} dot={false}>{roleLabel(u.role)}</Badge>
                    </td>
                    <td>{branchName(u.branch_id)}</td>
                    <td>
                      {u.role === "driver" ? (
                        driver ? (
                          <Link href={`/app/motoristas/${driver.id}`} className="text-sm text-ink-800 hover:text-brand-700">
                            <Badge tone="success">{driver.name}</Badge>
                          </Link>
                        ) : (
                          <span title="Vincule em Motoristas para associar checklists e abastecimentos">
                            <Badge tone="warning">Não vinculado</Badge>
                          </span>
                        )
                      ) : (
                        <span className="text-ink-400">—</span>
                      )}
                    </td>
                    <td>{u.active ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Inativo</Badge>}</td>
                    {canEdit && (
                      <td>
                        {manageable ? (
                          <div className="flex justify-end gap-1">
                            <EditUserDialog
                              user={u}
                              roles={isAdmin ? roleOpts : roleOpts.filter((r) => r.value !== "admin")}
                              branches={branches}
                              roleLocked={self && u.role === "admin" ? "Você não pode remover o próprio acesso de administrador." : undefined}
                            />
                            {u.active && <ResetPasswordButton id={u.id} name={u.full_name} />}
                            {!self && (
                              <ConfirmAction
                                action={setUserActive.bind(null, u.id, !u.active)}
                                title={u.active ? "Desativar usuário?" : "Reativar usuário?"}
                                description={
                                  u.active
                                    ? `${u.full_name} perderá o acesso imediatamente. O histórico e os registros feitos por ele são mantidos.`
                                    : `${u.full_name} voltará a acessar o sistema com o perfil ${roleLabel(u.role)}.`
                                }
                                confirmLabel={u.active ? "Desativar" : "Reativar"}
                                variant="ghost"
                                danger={u.active}
                              >
                                <Power /> <span className="hidden lg:inline">{u.active ? "Desativar" : "Reativar"}</span>
                              </ConfirmAction>
                            )}
                          </div>
                        ) : (
                          <p className="text-right text-xs text-ink-400">Somente administradores</p>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
