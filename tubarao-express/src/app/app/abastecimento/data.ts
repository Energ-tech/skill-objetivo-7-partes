import "server-only";
import { createClient } from "@/lib/supabase/server";
import { formatPlate } from "@/lib/format";
import type { Session } from "@/lib/auth";

export type VehicleHint = {
  label: string;
  odometer: number;
  fuelType: string | null;
  tank: number | null;
  expectedKml: number | null;
  avgKml: number | null;
  lastFuel: { at: string; km: number } | null;
};

/** Veículos ativos com hodômetro atual, consumo esperado e último abastecimento (para dicas no formulário). */
export async function getVehicleHints(includeId?: string, editing?: { id: string; at: string }) {
  const supabase = await createClient();
  const [{ data: vehicles }, { data: entries }] = await Promise.all([
    supabase
      .from("vehicles")
      .select("id, plate, brand, model, status, odometer_km, fuel_type, tank_capacity_l, expected_km_per_l")
      .order("plate"),
    supabase.from("fuel_entries").select("id, vehicle_id, fueled_at, odometer_km, km_per_liter").order("fueled_at", { ascending: false }).limit(3000),
  ]);
  const hints: Record<string, VehicleHint> = {};
  const kml: Record<string, number[]> = {};
  const last: Record<string, { at: string; km: number }> = {};
  for (const e of entries ?? []) {
    if (editing && (e.id === editing.id || Date.parse(e.fueled_at) >= Date.parse(editing.at))) continue;
    if (!last[e.vehicle_id]) last[e.vehicle_id] = { at: e.fueled_at, km: Number(e.odometer_km) };
    if (e.km_per_liter) {
      const arr = (kml[e.vehicle_id] ??= []);
      if (arr.length < 10) arr.push(Number(e.km_per_liter));
    }
  }
  const options: { value: string; label: string }[] = [];
  for (const v of vehicles ?? []) {
    if (!["active", "maintenance"].includes(v.status) && v.id !== includeId) continue;
    const label = `${formatPlate(v.plate)} · ${v.brand} ${v.model}`;
    options.push({ value: v.id, label });
    const arr = kml[v.id];
    hints[v.id] = {
      label,
      odometer: Number(v.odometer_km ?? 0),
      fuelType: v.fuel_type,
      tank: v.tank_capacity_l ? Number(v.tank_capacity_l) : null,
      expectedKml: v.expected_km_per_l ? Number(v.expected_km_per_l) : null,
      avgKml: arr?.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null,
      lastFuel: last[v.id] ?? null,
    };
  }
  return { options, hints };
}

/** Cadastro de motorista vinculado ao usuário logado (perfil motorista). */
export async function getOwnDriver(session: Session) {
  const supabase = await createClient();
  const { data } = await supabase.from("drivers").select("id, name").eq("profile_id", session.userId).maybeSingle();
  return data as { id: string; name: string } | null;
}

export const isDriverRole = (session: Session) => session.profile.role === "driver";
