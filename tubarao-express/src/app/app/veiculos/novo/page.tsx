import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { VehicleForm } from "../vehicle-form";
import { createVehicle } from "../actions";

export const metadata: Metadata = { title: "Novo veículo" };

export default async function NewVehiclePage() {
  await requirePermission("vehicles", "create");
  const branches = await getBranchOptions();
  return (
    <>
      <PageHeader
        title="Novo veículo"
        description="Cadastre caminhões, cavalos mecânicos, carretas, utilitários e outros veículos."
        breadcrumbs={[{ label: "Veículos", href: "/app/veiculos" }, { label: "Novo" }]}
      />
      <Card>
        <CardBody>
          <VehicleForm
            action={createVehicle}
            branches={branches}
            cancelHref="/app/veiculos"
            defaults={{ status: "active", odometer_km: 0, branch_id: branches[0]?.value, fuel_type: "diesel_s10" }}
          />
        </CardBody>
      </Card>
    </>
  );
}
