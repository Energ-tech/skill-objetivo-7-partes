import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission, can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ChecklistApp } from "./checklist-app";
import type { RefBundle, RefDriver } from "./offline-store";
import type { TemplateItem } from "../shared";

export const metadata: Metadata = { title: "Novo checklist" };

export default async function NewChecklistPage() {
  const session = await requirePermission("checklists", "create");
  const supabase = await createClient();
  const isDriver = session.profile.role === "driver";

  const [{ data: vehicles }, { data: templates }, driversRes, currentDriverRes] = await Promise.all([
    supabase.from("vehicles").select("id, plate, brand, model, type, odometer_km, status").in("status", ["active", "maintenance"]).order("plate"),
    supabase.from("checklist_templates").select("id, name, kind, vehicle_types, items, version").eq("active", true).order("kind").order("name"),
    isDriver
      ? Promise.resolve({ data: [] as RefDriver[] })
      : supabase.from("drivers").select("id, name").eq("active", true).order("name"),
    isDriver ? supabase.from("drivers").select("id, name").eq("profile_id", session.userId).limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const currentDriver = (currentDriverRes.data as RefDriver | null) ?? null;
  const bundle: RefBundle = {
    companyId: session.company.id,
    userId: session.userId,
    userName: session.profile.full_name,
    role: session.profile.role,
    currentDriver,
    vehicles: (vehicles ?? []).map((v) => ({ ...v, odometer_km: Number(v.odometer_km) })),
    templates: (templates ?? []).map((t) => ({ ...t, items: (t.items ?? []) as TemplateItem[], vehicle_types: t.vehicle_types ?? [] })),
    drivers: isDriver ? (currentDriver ? [currentDriver] : []) : ((driversRes.data ?? []) as RefDriver[]),
    generatedAt: new Date().toISOString(),
  };

  return (
    <>
      <PageHeader
        title="Novo checklist"
        description="Inspeção do veículo na saída ou no retorno. Funciona sem internet: o envio é feito automaticamente quando a conexão voltar."
        breadcrumbs={[{ label: "Checklists", href: "/app/checklists" }, { label: "Novo" }]}
      />
      <ChecklistApp initialBundle={bundle} canViewList={can(session, "checklists", "view")} canManageTemplates={can(session, "checklists", "create") && !isDriver} />
    </>
  );
}
