import type { Metadata } from "next";
import { Fuel } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { requirePermission, can } from "@/lib/auth";
import { getDriverOptions } from "@/lib/options";
import { toLocalInput } from "@/lib/format";
import { FuelForm } from "../fuel-form";
import { createFuelEntry } from "../actions";
import { getOwnDriver, getVehicleHints, isDriverRole } from "../data";

export const metadata: Metadata = { title: "Novo abastecimento" };

export default async function NewFuelPage({ searchParams }: PageProps<"/app/abastecimento/novo">) {
  const session = await requirePermission("fuel", "create");
  const sp = await searchParams;
  const driverRole = isDriverRole(session);
  const [{ options: vehicles, hints }, drivers, own] = await Promise.all([
    getVehicleHints(),
    driverRole ? Promise.resolve([]) : getDriverOptions(),
    driverRole ? getOwnDriver(session) : Promise.resolve(null),
  ]);
  const preVehicle = typeof sp.veiculo === "string" && hints[sp.veiculo] ? sp.veiculo : "";

  const header = (
    <PageHeader
      title="Novo abastecimento"
      description="Registre o abastecimento com o hodômetro no momento da bomba. O consumo e as divergências são calculados automaticamente."
      breadcrumbs={[{ label: "Abastecimento", href: "/app/abastecimento" }, { label: "Novo" }]}
    />
  );

  if (driverRole && !own)
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Fuel}
            title="Seu usuário não está vinculado a um motorista"
            description="Peça ao gestor da frota para vincular seu usuário ao seu cadastro de motorista. Depois disso você poderá lançar abastecimentos."
          />
        </Card>
      </>
    );

  if (vehicles.length === 0)
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Fuel}
            title="Nenhum veículo ativo disponível"
            description="Cadastre ao menos um veículo ativo para registrar abastecimentos."
            action={can(session, "vehicles", "create") && <ButtonLink href="/app/veiculos/novo">Cadastrar veículo</ButtonLink>}
          />
        </Card>
      </>
    );

  return (
    <>
      {header}
      <Card>
        <CardBody>
          <FuelForm
            action={createFuelEntry}
            vehicles={vehicles}
            hints={hints}
            drivers={drivers}
            fixedDriver={own}
            cancelHref="/app/abastecimento"
            defaults={{
              fueled_at: toLocalInput(),
              full_tank: true,
              vehicle_id: preVehicle,
              fuel_type: (preVehicle && hints[preVehicle]?.fuelType) || "diesel_s10",
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}
