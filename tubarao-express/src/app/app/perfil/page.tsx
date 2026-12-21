import type { Metadata } from "next";
import { Download, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DetailList } from "@/components/ui/detail-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES, roleLabel } from "@/lib/modules";
import { fmtDateTime } from "@/lib/format";
import { PasswordForm, ProfileForm } from "./profile-forms";

export const metadata: Metadata = { title: "Meu perfil" };

export default async function ProfilePage() {
  const session = await requireSession();
  const supabase = await createClient();
  const [{ data: branch }, { data: extra }, { data: driver }] = await Promise.all([
    session.profile.branch_id
      ? supabase.from("branches").select("name").eq("id", session.profile.branch_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("profiles").select("created_at").eq("id", session.userId).single(),
    supabase.from("drivers").select("name").eq("profile_id", session.userId).maybeSingle(),
  ]);
  const p = session.profile;

  return (
    <>
      <PageHeader
        title="Meu perfil"
        description="Seus dados de acesso, senha e privacidade."
        breadcrumbs={[{ label: "Início", href: "/app" }, { label: "Meu perfil" }]}
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Dados pessoais" description="Nome exibido no sistema e nos registros de auditoria." />
            <CardBody>
              <ProfileForm defaults={{ full_name: p.full_name, phone: p.phone ?? "" }} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Alterar senha" description="Por segurança, confirme a senha atual." />
            <CardBody>
              <PasswordForm />
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Acesso" />
            <CardBody>
              <DetailList
                items={[
                  { label: "E-mail", value: session.email },
                  { label: "Perfil", value: <Badge tone="brand">{roleLabel(p.role)}</Badge> },
                  { label: "Empresa", value: session.company.trade_name || session.company.name },
                  { label: "Unidade", value: branch?.name ?? "Todas / não definida" },
                  ...(p.role === "driver" ? [{ label: "Cadastro de motorista", value: driver?.name ?? "Não vinculado" }] : []),
                  { label: "Usuário desde", value: fmtDateTime(extra?.created_at) },
                ]}
              />
              <p className="mt-4 rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
                {ROLES.find((r) => r.key === p.role)?.description} Para alterar o perfil ou a unidade, fale com o administrador.
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Privacidade (LGPD)" />
            <CardBody className="space-y-3 text-sm text-ink-600">
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                Você pode obter uma cópia dos seus dados pessoais e do histórico das ações que realizou no sistema.
              </p>
              <a href="/app/perfil/exportar" className={buttonClass({ variant: "outline" }, "w-full")} download>
                <Download /> Exportar meus dados (JSON)
              </a>
              <p className="text-xs text-ink-500">
                Para correção, anonimização ou exclusão, entre em contato com o administrador da empresa
                {typeof session.company.settings?.dpo_email === "string" && session.company.settings.dpo_email
                  ? ` ou com o encarregado de dados (${session.company.settings.dpo_email}).`
                  : "."}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
