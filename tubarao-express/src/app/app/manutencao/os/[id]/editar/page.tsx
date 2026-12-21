import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getUserOptions } from "@/lib/options";
import { formatPlate } from "@/lib/format";
import { WorkOrderForm } from "../../work-order-form";
import { updateWorkOrder } from "../../../actions";

export const metadata: Metadata = { title: "Editar ordem de serviço" };

export default async function EditWorkOrderPage({ params }: PageProps<"/app/manutencao/os/[id]/editar">) {
  await requirePermission("maintenance", "edit");
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: wo }, users] = await Promise.all([
    supabase.from("work_orders").select("*, vehicles(plate, brand, model)").eq("id", id).maybeSingle(),
    getUserOptions(["mechanic", "fleet_manager", "admin", "operator"]),
  ]);
  if (!wo) notFound();
  const v = wo.vehicles as unknown as { plate: string; brand: string; model: string };
  return (
    <>
      <PageHeader
        title={`Editar OS #${wo.number}`}
        breadcrumbs={[
          { label: "Manutenção", href: "/app/manutencao" },
          { label: `OS #${wo.number}`, href: `/app/manutencao/os/${id}` },
          { label: "Editar" },
        ]}
      />
      <Card>
        <CardBody>
          <WorkOrderForm
            action={updateWorkOrder.bind(null, id)}
            vehicleLabel={`${formatPlate(v.plate)} · ${v.brand} ${v.model}`}
            users={users}
            cancelHref={`/app/manutencao/os/${id}`}
            completed={wo.status === "completed"}
            defaults={wo}
          />
        </CardBody>
      </Card>
    </>
  );
}
