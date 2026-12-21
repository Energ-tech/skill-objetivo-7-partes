import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Usuários com perfil motorista ainda não vinculados (mais o vinculado ao motorista atual). */
export async function getDriverUserOptions(currentProfileId?: string | null) {
  const supabase = await createClient();
  const [{ data: profiles }, { data: linked }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email").eq("role", "driver").eq("active", true).order("full_name"),
    supabase.from("drivers").select("profile_id").not("profile_id", "is", null),
  ]);
  const taken = new Set((linked ?? []).map((d) => d.profile_id as string));
  return (profiles ?? [])
    .filter((p) => p.id === currentProfileId || !taken.has(p.id))
    .map((p) => ({ value: p.id as string, label: p.email ? `${p.full_name} (${p.email})` : (p.full_name as string) }));
}
