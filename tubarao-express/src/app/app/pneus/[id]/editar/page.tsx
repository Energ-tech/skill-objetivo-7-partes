import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { TireForm } from "../../tire-form";
import { updateTire } from "../../actions";

export const metadata: Metadata = { title: "Editar pneu" };

export default async function EditTirePage({ params }: PageProps<"/app/pneus/[id]/editar">) {
  const { id } = await params;
  await requirePermission("tires", "edit");
  const supabase = await createClient();
  const { data: t } = await supabase.from("tires").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  const branches = await getBranchOptions();
  return (
    <>
      <PageHeader
        title={`Editar pneu ${t.serial_number}`}
        breadcrumbs={[{ label: "Pneus", href: "/app/pneus" }, { label: t.serial_number, href: `/app/pneus/${id}` }, { label: "Editar" }]}
      />
      <Card>
        <CardBody>
          <TireForm action={updateTire.bind(null, id)} branches={branches} cancelHref={`/app/pneus/${id}`} defaults={t} isEdit />
        </CardBody>
      </Card>
    </>
  );
}
