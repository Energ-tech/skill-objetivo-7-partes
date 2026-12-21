import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** LGPD (art. 18): exportação dos dados pessoais do próprio titular em JSON. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) {
    console.error("export_my_data", error);
    return NextResponse.json({ error: "Não foi possível gerar a exportação." }, { status: 500 });
  }
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="meus-dados-tubarao-express-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
