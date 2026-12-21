import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { TemplateForm } from "../template-form";
import { createTemplate } from "../../actions";

export const metadata: Metadata = { title: "Novo modelo de checklist" };

export default async function NewTemplatePage() {
  await requirePermission("checklists", "create");
  return (
    <>
      <PageHeader
        title="Novo modelo de checklist"
        description="Organize os itens em seções. Itens obrigatórios precisam ser respondidos; itens críticos com problema geram OS urgente."
        breadcrumbs={[
          { label: "Checklists", href: "/app/checklists" },
          { label: "Modelos", href: "/app/checklists/modelos" },
          { label: "Novo" },
        ]}
      />
      <Card>
        <CardBody>
          <TemplateForm action={createTemplate} defaults={{ kind: "departure", active: "true" }} initialItems={[]} cancelHref="/app/checklists/modelos" />
        </CardBody>
      </Card>
    </>
  );
}
