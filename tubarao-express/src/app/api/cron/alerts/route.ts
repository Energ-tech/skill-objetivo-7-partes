import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Chamado pelo Vercel Cron: recalcula os alertas de todas as empresas. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ ok: false, error: "Não autorizado." }, { status: 401 });
  const supabase = createAdminClient();
  const started = Date.now();
  const { data, error } = await supabase.rpc("refresh_alerts", { p_company: null });
  if (error) {
    console.error("cron/alerts", error);
    return NextResponse.json({ ok: false, error: "Falha ao atualizar alertas." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, alerts: data ?? 0, durationMs: Date.now() - started, at: new Date().toISOString() });
}
