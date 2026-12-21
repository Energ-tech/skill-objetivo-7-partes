import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { AuditTrail } from "@/components/app/audit-trail";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TemplateForm } from "../template-form";
import { updateTemplate } from "../../actions";
import type { TemplateItem } from "../../shared";

export const metadata: Metadata = { title: "Editar modelo de checklist" };

export default async function EditTemplatePage({ params }: PageProps<"/app/checklists/modelos/[id]">) {
  await requirePermission("checklists", "edit");
  const { id } = await params;
  const supabase = await createClient();
  const { data: t } = await supabase.from("checklist_templates").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  return (
    <>
      <PageHeader
        title={t.name}
        description={`Versão atual: v${t.version}. Checklists enviados com versões anteriores são marcados como conflito na sincronização.`}
        breadcrumbs={[
          { label: "Checklists", href: "/app/checklists" },
          { label: "Modelos", href: "/app/checklists/modelos" },
          { label: t.name },
        ]}
      />
      <div className="space-y-6">
        <Card>
          <CardBody>
            <TemplateForm
              action={updateTemplate.bind(null, id)}
              defaults={{ name: t.name, kind: t.kind, active: String(t.active), vehicle_types: t.vehicle_types ?? [] }}
              initialItems={(t.items ?? []) as TemplateItem[]}
              cancelHref="/app/checklists/modelos"
              version={t.version}
            />
          </CardBody>
        </Card>
        <AuditTrail table="checklist_templates" recordId={id} fieldLabels={{ name: "Nome", kind: "Tipo", items: "Itens", active: "Ativo", version: "Versão", vehicle_types: "Tipos de veículo" }} />
      </div>
    </>
  );
}
