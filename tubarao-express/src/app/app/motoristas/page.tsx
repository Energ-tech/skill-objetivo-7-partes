import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, IdCard, Plus, UserCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { Pagination, Table } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, todayISO } from "@/lib/format";
import { addDaysISO, cnhStatus, formatPhone, maskCpf } from "./utils";

export const metadata: Metadata = { title: "Motoristas" };
const PAGE_SIZE = 20;

export default async function DriversPage({ searchParams }: PageProps<"/app/motoristas">) {
  const session = await requirePermission("drivers");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const cnh = typeof sp.cnh === "string" ? sp.cnh : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const today = todayISO();
  const in30 = addDaysISO(today, 30);

  const supabase = await createClient();
  let query = supabase
    .from("drivers")
    .select("id, name, cpf, cnh_number, cnh_category, cnh_expiry, phone, active, profiles(full_name)", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%,()*]/g, "");
    const digits = safe.replace(/\D/g, "");
    const ors = [`name.ilike.%${safe}%`];
    if (digits) ors.push(`cpf.ilike.%${digits}%`, `cnh_number.ilike.%${digits}%`);
    query = query.or(ors.join(","));
  }
  if (status === "ativo") query = query.eq("active", true);
  if (status === "inativo") query = query.eq("active", false);
  if (cnh === "vencida") query = query.lt("cnh_expiry", today);
  if (cnh === "vencendo") query = query.gte("cnh_expiry", today).lte("cnh_expiry", in30);
  if (cnh === "sem") query = query.is("cnh_expiry", null);

  const [{ data: rows, count }, { data: summary }] = await Promise.all([query, supabase.from("drivers").select("active, cnh_expiry")]);

  const totals = { total: summary?.length ?? 0, active: 0, expired: 0, expiring: 0 };
  for (const d of summary ?? []) {
    if (d.active) totals.active++;
    if (d.active && d.cnh_expiry && d.cnh_expiry < today) totals.expired++;
    else if (d.active && d.cnh_expiry && d.cnh_expiry <= in30) totals.expiring++;
  }
  const hasFilters = !!(q || status || cnh);
  const canCreate = can(session, "drivers", "create");

  return (
    <>
      <PageHeader
        title="Motoristas"
        description="Cadastro de condutores, controle de habilitação (CNH) e histórico de abastecimentos, multas e checklists."
        actions={
          canCreate && (
            <ButtonLink href="/app/motoristas/novo">
              <Plus /> Novo motorista
            </ButtonLink>
          )
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Motoristas" value={totals.total} icon={Users} />
        <StatCard label="Ativos" value={totals.active} icon={UserCheck} tone="success" href="/app/motoristas?status=ativo" />
        <StatCard label="CNH vencida" value={totals.expired} icon={AlertTriangle} tone="danger" href="/app/motoristas?cnh=vencida&status=ativo" />
        <StatCard label="CNH vence em 30 dias" value={totals.expiring} icon={IdCard} tone="warning" href="/app/motoristas?cnh=vencendo&status=ativo" />
      </div>
      <Card>
        <FilterBar basePath="/app/motoristas" q={q} placeholder="Nome, CPF ou nº da CNH" hasFilters={hasFilters}>
          <FilterSelect
            name="status"
            value={status}
            placeholder="Todas as situações"
            options={[
              { value: "ativo", label: "Ativos" },
              { value: "inativo", label: "Inativos" },
            ]}
          />
          <FilterSelect
            name="cnh"
            value={cnh}
            placeholder="Qualquer CNH"
            options={[
              { value: "vencida", label: "CNH vencida" },
              { value: "vencendo", label: "CNH vencendo (30 dias)" },
              { value: "sem", label: "Sem validade informada" },
            ]}
          />
        </FilterBar>
        {!rows || rows.length === 0 ? (
          hasFilters ? (
            <EmptyState icon={Users} title="Nenhum motorista encontrado" description="Ajuste a busca ou os filtros para ver outros resultados." />
          ) : (
            <EmptyState
              icon={Users}
              title="Cadastre o primeiro motorista"
              description="Informe CPF e CNH para receber alertas de vencimento. Vincule um usuário com perfil Motorista para que ele faça checklists e lance abastecimentos pelo celular."
              action={
                canCreate && (
                  <ButtonLink href="/app/motoristas/novo">
                    <Plus /> Cadastrar motorista
                  </ButtonLink>
                )
              }
            />
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>CPF</th>
                  <th>CNH</th>
                  <th>Validade da CNH</th>
                  <th>Telefone</th>
                  <th>Usuário vinculado</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const st = cnhStatus(d.cnh_expiry, today);
                  const user = (d.profiles as unknown as { full_name: string } | null)?.full_name;
                  return (
                    <tr key={d.id}>
                      <td>
                        <Link href={`/app/motoristas/${d.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {d.name}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs tabular-nums">{maskCpf(d.cpf)}</td>
                      <td>
                        {d.cnh_number ? (
                          <span className="whitespace-nowrap tabular-nums">
                            {d.cnh_number}
                            {d.cnh_category && <span className="ml-1.5 rounded bg-ink-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-700">{d.cnh_category}</span>}
                          </span>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular-nums">{fmtDate(d.cnh_expiry)}</span>
                          {d.cnh_expiry && st.tone !== "success" && <Badge tone={st.tone}>{st.label}</Badge>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">{formatPhone(d.phone)}</td>
                      <td>{user ?? <span className="text-ink-400">—</span>}</td>
                      <td>{d.active ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Inativo</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/app/motoristas" params={{ q, status, cnh }} />
          </>
        )}
      </Card>
    </>
  );
}
