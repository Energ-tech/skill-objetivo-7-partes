import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getDriverOptions, getVehicleOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { toLocalInput } from "@/lib/format";
import { FineForm } from "../../fine-form";
import { updateFine } from "../../actions";

export const metadata: Metadata = { title: "Editar multa" };

export default async function EditFinePage({ params }: PageProps<"/app/multas/[id]/editar">) {
  const { id } = await params;
  await requirePermission("fines", "edit");
  const supabase = await createClient();
  const { data: f } = await supabase.from("fines").select("*, drivers(id, name)").eq("id", id).maybeSingle();
  if (!f) notFound();
  const [vehicles, activeDrivers] = await Promise.all([getVehicleOptions(), getDriverOptions()]);
  const current = f.drivers as { id: string; name: string } | null;
  const drivers = current && !activeDrivers.some((d) => d.value === current.id)
    ? [...activeDrivers, { value: current.id, label: `${current.name} (inativo)` }]
    : activeDrivers;
  return (
    <>
      <PageHeader
        title={`Editar multa ${f.ait_number}`}
        breadcrumbs={[{ label: "Multas", href: "/app/multas" }, { label: `AIT ${f.ait_number}`, href: `/app/multas/${id}` }, { label: "Editar" }]}
      />
      <Card>
        <CardBody>
          <FineForm
            action={updateFine.bind(null, id)}
            vehicles={vehicles}
            drivers={drivers}
            cancelHref={`/app/multas/${id}`}
            defaults={{ ...f, plate: f.vehicle_id ? "" : f.plate, infraction_at: toLocalInput(f.infraction_at) }}
          />
        </CardBody>
      </Card>
    </>
  );
}
