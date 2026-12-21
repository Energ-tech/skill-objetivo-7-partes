import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { DriverForm } from "../../driver-form";
import { updateDriver } from "../../actions";
import { getDriverUserOptions } from "../../data";
import { formatCpf, formatPhone } from "../../utils";

export const metadata: Metadata = { title: "Editar motorista" };

export default async function EditDriverPage({ params }: PageProps<"/app/motoristas/[id]/editar">) {
  const { id } = await params;
  await requirePermission("drivers", "edit");
  const supabase = await createClient();
  const { data: d } = await supabase.from("drivers").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  const [branches, users] = await Promise.all([getBranchOptions(), getDriverUserOptions(d.profile_id)]);
  return (
    <>
      <PageHeader
        title={`Editar ${d.name}`}
        breadcrumbs={[{ label: "Motoristas", href: "/app/motoristas" }, { label: d.name, href: `/app/motoristas/${id}` }, { label: "Editar" }]}
      />
      <Card>
        <CardBody>
          <DriverForm
            action={updateDriver.bind(null, id)}
            branches={branches}
            users={users}
            cancelHref={`/app/motoristas/${id}`}
            defaults={{ ...d, cpf: d.cpf ? formatCpf(d.cpf) : "", phone: d.phone ? formatPhone(d.phone) : "" }}
          />
        </CardBody>
      </Card>
    </>
  );
}
