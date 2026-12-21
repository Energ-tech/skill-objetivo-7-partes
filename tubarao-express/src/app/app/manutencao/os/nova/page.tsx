import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Truck } from "lucide-react";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getUserOptions } from "@/lib/options";
import { formatPlate } from "@/lib/format";
import { vehicleTypeLabels } from "@/lib/labels";
import { WorkOrderForm } from "../work-order-form";
import { createWorkOrder } from "../../actions";

export const metadata: Metadata = { title: "Nova ordem de serviço" };

export default async function NewWorkOrderPage({ searchParams }: PageProps<"/app/manutencao/os/nova">) {
  const session = await requirePermission("maintenance", "create");
  const sp = await searchParams;
  const vehicleParam = typeof sp.vehicle === "string" ? sp.vehicle : "";
  const supabase = await createClient();
  const [{ data: vehicles }, users] = await Promise.all([
    supabase.from("vehicles").select("id, plate, brand, model, type, odometer_km").in("status", ["active", "maintenance"]).order("plate"),
    getUserOptions(["mechanic", "fleet_manager", "admin", "operator"]),
  ]);
  const list = vehicles ?? [];
  const vehicleOpts = list.map((v) => ({
    value: v.id,
    label: `${formatPlate(v.plate)} · ${v.brand} ${v.model} (${vehicleTypeLabels[v.type] ?? v.type})`,
  }));
  const kmMap = Object.fromEntries(list.map((v) => [v.id, Number(v.odometer_km)]));
  const preset = list.find((v) => v.id === vehicleParam);

  return (
    <>
      <PageHeader
        title="Nova ordem de serviço"
        description="Abra uma OS corretiva, preventiva ou de inspeção. O veículo passa para o status Em manutenção."
        breadcrumbs={[{ label: "Manutenção", href: "/app/manutencao" }, { label: "Nova OS" }]}
      />
      <Card>
        {list.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="Nenhum veículo ativo"
            description="Cadastre um veículo (ou reative um existente) para abrir ordens de serviço."
            action={
              can(session, "vehicles", "create") && <ButtonLink href="/app/veiculos/novo">Cadastrar veículo</ButtonLink>
            }
          />
        ) : (
          <CardBody>
            <WorkOrderForm
              action={createWorkOrder}
              vehicles={vehicleOpts}
              vehicleKm={kmMap}
              users={users}
              cancelHref={preset ? `/app/veiculos/${preset.id}?tab=manutencao` : "/app/manutencao"}
              defaults={{
                vehicle_id: preset?.id,
                odometer_km: preset ? Number(preset.odometer_km) : undefined,
                type: "corrective",
                priority: "medium",
              }}
            />
          </CardBody>
        )}
      </Card>
    </>
  );
}
