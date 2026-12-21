import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { DriverForm } from "../driver-form";
import { createDriver } from "../actions";
import { getDriverUserOptions } from "../data";

export const metadata: Metadata = { title: "Novo motorista" };

export default async function NewDriverPage() {
  await requirePermission("drivers", "create");
  const [branches, users] = await Promise.all([getBranchOptions(), getDriverUserOptions()]);
  return (
    <>
      <PageHeader
        title="Novo motorista"
        description="Cadastre os dados pessoais, a habilitação e, se desejar, vincule um usuário para o motorista usar o app."
        breadcrumbs={[{ label: "Motoristas", href: "/app/motoristas" }, { label: "Novo" }]}
      />
      <Card>
        <CardBody>
          <DriverForm action={createDriver} branches={branches} users={users} cancelHref="/app/motoristas" defaults={{ active: true, branch_id: branches[0]?.value }} />
        </CardBody>
      </Card>
    </>
  );
}
