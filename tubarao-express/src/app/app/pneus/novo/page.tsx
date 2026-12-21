import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { getBranchOptions } from "@/lib/options";
import { todayISO } from "@/lib/format";
import { TireForm } from "../tire-form";
import { createTire } from "../actions";

export const metadata: Metadata = { title: "Novo pneu" };

export default async function NewTirePage() {
  await requirePermission("tires", "create");
  const branches = await getBranchOptions();
  return (
    <>
      <PageHeader
        title="Novo pneu"
        description="O pneu entra no estoque e fica disponível para instalação nos veículos."
        breadcrumbs={[{ label: "Pneus", href: "/app/pneus" }, { label: "Novo" }]}
      />
      <Card>
        <CardBody>
          <TireForm
            action={createTire}
            branches={branches}
            cancelHref="/app/pneus"
            defaults={{
              purchase_date: todayISO(),
              initial_tread_mm: 18,
              min_tread_mm: 3,
              recommended_pressure_psi: 110,
              max_retreads: 2,
              expected_life_km: 120000,
              km_initial: 0,
              branch_id: branches[0]?.value,
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}
