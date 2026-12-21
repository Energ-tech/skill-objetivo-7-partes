import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatPlate } from "@/lib/format";
import { vehicleTypeLabels } from "@/lib/labels";

export type Option = { value: string; label: string };

export const getBranchOptions = cache(async (): Promise<Option[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("id, name").eq("active", true).order("name");
  return (data ?? []).map((b) => ({ value: b.id, label: b.name }));
});

export const getVehicleOptions = cache(async (opts: { onlyActive?: boolean } = {}): Promise<Option[]> => {
  const supabase = await createClient();
  let q = supabase.from("vehicles").select("id, plate, brand, model, type, status").order("plate");
  if (opts.onlyActive) q = q.in("status", ["active", "maintenance"]);
  const { data } = await q;
  return (data ?? []).map((v) => ({
    value: v.id,
    label: `${formatPlate(v.plate)} · ${v.brand} ${v.model} (${vehicleTypeLabels[v.type] ?? v.type})`,
  }));
});

export const getDriverOptions = cache(async (): Promise<Option[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("drivers").select("id, name").eq("active", true).order("name");
  return (data ?? []).map((d) => ({ value: d.id, label: d.name }));
});

export const getUserOptions = cache(async (roles?: string[]): Promise<Option[]> => {
  const supabase = await createClient();
  let q = supabase.from("profiles").select("id, full_name, role").eq("active", true).order("full_name");
  if (roles) q = q.in("role", roles);
  const { data } = await q;
  return (data ?? []).map((p) => ({ value: p.id, label: p.full_name }));
});
