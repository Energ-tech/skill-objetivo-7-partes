import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { formatPlate } from "@/lib/format";
import { VehicleForm } from "../../vehicle-form";
import { updateVehicle } from "../../actions";

export const metadata: Metadata = { title: "Editar veículo" };

export default async function EditVehiclePage({ params }: PageProps<"/app/veiculos/[id]/editar">) {
  const { id } = await params;
  await requirePermission("vehicles", "edit");
  const supabase = await createClient();
  const { data: v } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (!v) notFound();
  const branches = await getBranchOptions();
  return (
    <>
      <PageHeader
        title={`Editar ${formatPlate(v.plate)}`}
        breadcrumbs={[{ label: "Veículos", href: "/app/veiculos" }, { label: formatPlate(v.plate), href: `/app/veiculos/${id}` }, { label: "Editar" }]}
      />
      <Card>
        <CardBody>
          <VehicleForm
            action={updateVehicle.bind(null, id)}
            branches={branches}
            cancelHref={`/app/veiculos/${id}`}
            defaults={{ ...v, tire_positions: (v.tire_positions ?? []).join(", ") }}
          />
        </CardBody>
      </Card>
    </>
  );
}
