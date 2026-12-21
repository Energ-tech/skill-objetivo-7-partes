import type { Metadata } from "next";
import Link from "next/link";
import { Building2, DatabaseBackup, FileDown, Lock, Power, ShieldCheck, Trash2, UserCog } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteBranch, setBranchActive } from "./actions";
import { BranchDialog, CompanyForm } from "./settings-forms";
import { formatCnpj } from "./_shared";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage({ searchParams }: PageProps<"/app/configuracoes">) {
  const session = await requirePermission("settings");
  const sp = await searchParams;
  const tab = sp.tab === "unidades" || sp.tab === "privacidade" ? sp.tab : "empresa";
  const canEdit = can(session, "settings", "edit");
  const supabase = await createClient();
  const [{ data: company }, { data: branches }, { data: vehicleBranches }, { data: profileBranches }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", session.company.id).single(),
    supabase.from("branches").select("id, name, city, state, active").order("active", { ascending: false }).order("name"),
    supabase.from("vehicles").select("branch_id"),
    supabase.from("profiles").select("branch_id"),
  ]);
  const countBy = (rows: { branch_id: string | null }[] | null, id: string) => (rows ?? []).filter((r) => r.branch_id === id).length;
  const settings = (company?.settings ?? {}) as Record<string, string | null>;

  return (
    <>
      <PageHeader
        title="Configurações"
        description="Dados da empresa, unidades/filiais e política de privacidade e backup."
        breadcrumbs={[{ label: "Início", href: "/app" }, { label: "Configurações" }]}
      />
      <Tabs
        basePath="/app/configuracoes"
        active={tab}
        tabs={[
          { key: "empresa", label: "Empresa" },
          { key: "unidades", label: "Unidades", count: branches?.length ?? 0 },
          { key: "privacidade", label: "Backup e LGPD" },
        ]}
      />

      {tab === "empresa" && (
        <Card>
          <CardHeader
            title="Dados da empresa"
            description={company?.cnpj ? `CNPJ ${formatCnpj(company.cnpj)}` : "Complete o cadastro da empresa."}
            actions={!canEdit && <Badge tone="neutral">Somente leitura</Badge>}
          />
          <CardBody>
            <CompanyForm
              readOnly={!canEdit}
              defaults={{
                name: company?.name,
                trade_name: company?.trade_name,
                cnpj: company?.cnpj ? formatCnpj(company.cnpj) : "",
                phone: company?.phone,
                email: company?.email,
                city: company?.city,
                state: company?.state,
                dpo_name: settings.dpo_name,
                dpo_email: settings.dpo_email,
              }}
            />
          </CardBody>
        </Card>
      )}

      {tab === "unidades" && (
        <Card>
          <CardHeader
            title="Unidades e filiais"
            description="Usadas para separar veículos, pneus, motoristas e usuários por base operacional."
            actions={canEdit && <BranchDialog />}
          />
          {!branches || branches.length === 0 ? (
            <EmptyState icon={Building2} title="Nenhuma unidade cadastrada" description="Cadastre a matriz e as filiais da empresa." action={canEdit && <BranchDialog />} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Unidade</th>
                  <th>Cidade / UF</th>
                  <th className="text-right">Veículos</th>
                  <th className="text-right">Usuários</th>
                  <th>Status</th>
                  {canEdit && <th className="text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium text-ink-900">{b.name}</td>
                    <td>{[b.city, b.state].filter(Boolean).join(" / ") || "—"}</td>
                    <td className="text-right tabular-nums">{countBy(vehicleBranches, b.id)}</td>
                    <td className="text-right tabular-nums">{countBy(profileBranches, b.id)}</td>
                    <td>{b.active ? <Badge tone="success">Ativa</Badge> : <Badge tone="neutral">Inativa</Badge>}</td>
                    {canEdit && (
                      <td>
                        <div className="flex justify-end gap-1">
                          <BranchDialog branch={b} />
                          <ConfirmAction
                            action={setBranchActive.bind(null, b.id, !b.active)}
                            title={b.active ? "Desativar unidade?" : "Reativar unidade?"}
                            description={b.active ? `"${b.name}" deixará de aparecer nas opções de cadastro. Os registros vinculados são mantidos.` : `"${b.name}" voltará a aparecer nas opções de cadastro.`}
                            confirmLabel={b.active ? "Desativar" : "Reativar"}
                            variant="ghost"
                            danger={b.active}
                          >
                            <Power /> {b.active ? "Desativar" : "Reativar"}
                          </ConfirmAction>
                          <ConfirmAction
                            action={deleteBranch.bind(null, b.id)}
                            title="Excluir unidade?"
                            description={`A unidade "${b.name}" será excluída definitivamente. Só é possível excluir unidades sem registros vinculados.`}
                            confirmLabel="Excluir"
                            variant="ghost"
                            className="text-brand-700"
                          >
                            <Trash2 />
                          </ConfirmAction>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "privacidade" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><DatabaseBackup className="size-4 text-brand-600" /> Política de backup</span>} />
            <CardBody className="space-y-3 text-sm text-ink-700">
              <p>Os dados ficam no banco PostgreSQL gerenciado pelo <strong>Supabase</strong>, com criptografia em repouso (AES-256) e em trânsito (TLS).</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li><strong>Backups diários automáticos</strong> realizados pelo Supabase, sem ação manual.</li>
                <li><strong>Recuperação a um ponto no tempo (PITR)</strong> disponível conforme o plano contratado, permitindo restaurar o banco em qualquer momento da janela de retenção.</li>
                <li><strong>Retenção</strong>: de 7 dias (plano Pro) até 30 dias ou mais (planos superiores / PITR estendido), conforme contratação do ambiente de produção.</li>
                <li>Arquivos (fotos e documentos) ficam no Supabase Storage em buckets privados, com acesso apenas por links temporários assinados.</li>
                <li>Isolamento por empresa garantido no próprio banco (Row Level Security) e trilha de auditoria de todas as alterações.</li>
              </ul>
              <p className="text-xs text-ink-500">Restaurações são solicitadas pelo administrador ao suporte do Tubarão Express.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand-600" /> LGPD — proteção de dados</span>} />
            <CardBody className="space-y-3 text-sm text-ink-700">
              <ul className="space-y-2.5">
                <li className="flex gap-2"><FileDown className="mt-0.5 size-4 shrink-0 text-ink-500" /> <span><strong>Exportações</strong>: relatórios em Excel/PDF e, para cada usuário, a exportação dos próprios dados em <Link className="text-brand-700 hover:underline" href="/app/perfil">Meu perfil</Link>. Toda exportação fica registrada na auditoria.</span></li>
                <li className="flex gap-2"><Lock className="mt-0.5 size-4 shrink-0 text-ink-500" /> <span><strong>Acesso mínimo</strong>: cada perfil vê apenas os módulos liberados na matriz de permissões; motoristas veem somente os próprios registros.</span></li>
                <li className="flex gap-2"><UserCog className="mt-0.5 size-4 shrink-0 text-ink-500" /> <span><strong>Direitos do titular</strong>: correção, anonimização ou exclusão de dados pessoais são atendidas pelo encarregado da empresa.</span></li>
              </ul>
              <div className="rounded-lg border border-ink-200 bg-ink-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Encarregado (DPO)</p>
                {settings.dpo_email ? (
                  <p className="mt-1 text-ink-900">
                    {settings.dpo_name ? `${settings.dpo_name} · ` : ""}
                    <a className="text-brand-700 hover:underline" href={`mailto:${settings.dpo_email}`}>{settings.dpo_email}</a>
                  </p>
                ) : (
                  <p className="mt-1 text-ink-600">
                    Não informado.{" "}
                    {canEdit && <Link href="/app/configuracoes" className="text-brand-700 hover:underline">Configure na aba Empresa</Link>}
                  </p>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
