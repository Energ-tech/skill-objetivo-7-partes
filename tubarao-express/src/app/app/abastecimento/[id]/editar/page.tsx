import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getDriverOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { FuelForm } from "../../fuel-form";
import { updateFuelEntry } from "../../actions";
import { getOwnDriver, getVehicleHints, isDriverRole } from "../../data";

export const metadata: Metadata = { title: "Editar abastecimento" };

export default async function EditFuelPage({ params }: PageProps<"/app/abastecimento/[id]/editar">) {
  const { id } = await params;
  const session = await requirePermission("fuel", "edit");
  const supabase = await createClient();
  const { data: f } = await supabase.from("fuel_entries").select("*, drivers(id, name)").eq("id", id).maybeSingle();
  if (!f) notFound();
  const driverRole = isDriverRole(session);
  const [{ options: vehicles, hints }, activeDrivers, own] = await Promise.all([
    getVehicleHints(f.vehicle_id, { id, at: f.fueled_at }),
    driverRole ? Promise.resolve([]) : getDriverOptions(),
    driverRole ? getOwnDriver(session) : Promise.resolve(null),
  ]);
  // Mantém o motorista atual na lista mesmo se estiver inativo
  const cur = f.drivers as unknown as { id: string; name: string } | null;
  const drivers = cur && !activeDrivers.some((d) => d.value === cur.id) ? [...activeDrivers, { value: cur.id, label: `${cur.name} (inativo)` }] : activeDrivers;

  return (
    <>
      <PageHeader
        title="Editar abastecimento"
        description={`Lançamento de ${fmtDateTime(f.fueled_at)}. Alterações no hodômetro, litros ou valores recalculam o consumo e as divergências.`}
        breadcrumbs={[{ label: "Abastecimento", href: "/app/abastecimento" }, { label: fmtDateTime(f.fueled_at), href: `/app/abastecimento/${id}` }, { label: "Editar" }]}
      />
      <Card>
        <CardBody>
          <FuelForm
            action={updateFuelEntry.bind(null, id)}
            vehicles={vehicles}
            hints={hints}
            drivers={drivers}
            fixedDriver={own}
            cancelHref={`/app/abastecimento/${id}`}
            defaults={{ ...f, fueled_at: toLocalInput(f.fueled_at) }}
          />
        </CardBody>
      </Card>
    </>
  );
}
