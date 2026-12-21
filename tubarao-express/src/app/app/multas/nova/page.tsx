import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getDriverOptions, getVehicleOptions } from "@/lib/options";
import { toLocalInput } from "@/lib/format";
import { FineForm } from "../fine-form";
import { createFine } from "../actions";

export const metadata: Metadata = { title: "Nova multa" };

export default async function NewFinePage({ searchParams }: PageProps<"/app/multas/nova">) {
  await requirePermission("fines", "create");
  const sp = await searchParams;
  const [vehicles, drivers] = await Promise.all([getVehicleOptions(), getDriverOptions()]);
  const vehicle = typeof sp.vehicle === "string" && vehicles.some((v) => v.value === sp.vehicle) ? sp.vehicle : undefined;
  return (
    <>
      <PageHeader
        title="Nova multa"
        description="Registre o auto de infração recebido. Vencimentos e prazos de indicação passam a gerar alertas."
        breadcrumbs={[{ label: "Multas", href: "/app/multas" }, { label: "Nova" }]}
      />
      <Card>
        <CardBody>
          <FineForm
            action={createFine}
            vehicles={vehicles}
            drivers={drivers}
            cancelHref="/app/multas"
            defaults={{
              vehicle_id: vehicle,
              infraction_at: toLocalInput(),
              indication_status: "pending",
              responsible_charge: "company",
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}
