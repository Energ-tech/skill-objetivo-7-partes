"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.rpc("log_action", { p_action: "CUSTOM", p_table: "auth", p_record: null, p_description: "Saiu do sistema" });
  await supabase.auth.signOut();
  redirect("/login");
}
