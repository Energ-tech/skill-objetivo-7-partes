import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatPlate } from "@/lib/format";
import { exportSchema, fileName, getReport, type ExportContext } from "@/lib/reports";
import { buildExcel } from "@/lib/reports/excel";
import { buildPdf } from "@/lib/reports/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function GET(request: NextRequest, ctx: RouteContext<"/api/reports/[report]">) {
  const session = await getSession();
  if (!session) return json(401, "Sessão expirada. Entre novamente para exportar relatórios.");
  if (!can(session, "reports", "view")) return json(403, "Você não tem permissão para exportar relatórios.");

  const { report: reportId } = await ctx.params;
  const report = getReport(reportId);
  if (!report) return json(404, "Relatório não encontrado.");

  const sp = request.nextUrl.searchParams;
  const parsed = exportSchema.safeParse({
    format: sp.get("format") ?? "",
    from: sp.get("from") ?? "",
    to: sp.get("to") ?? "",
    vehicle: sp.get("vehicle") ?? undefined,
    branch: sp.get("branch") ?? undefined,
  });
  if (!parsed.success) return json(400, parsed.error.issues.map((i) => i.message).join("; "));
  const { format, from, to, vehicle, branch } = parsed.data;
  const filters = { from, to, vehicleId: vehicle, branchId: branch };

  const supabase = await createClient();
  try {
    const [result, vehicleRow, branchRow] = await Promise.all([
      report.fetch(supabase, filters),
      vehicle ? supabase.from("vehicles").select("plate, brand, model").eq("id", vehicle).maybeSingle() : null,
      branch ? supabase.from("branches").select("name").eq("id", branch).maybeSingle() : null,
    ]);
    if (vehicle && !vehicleRow?.data) return json(404, "Veículo não encontrado.");
    if (branch && !branchRow?.data) return json(404, "Unidade não encontrada.");

    const exportCtx: ExportContext = {
      report,
      filters,
      vehicleLabel: vehicleRow?.data ? `${formatPlate(vehicleRow.data.plate)} (${vehicleRow.data.brand} ${vehicleRow.data.model})` : null,
      branchLabel: branchRow?.data?.name ?? null,
      companyName: session.company.trade_name || session.company.name,
      issuedAt: new Date(),
      issuedBy: session.profile.full_name,
    };

    const file = format === "xlsx" ? await buildExcel(exportCtx, result) : await buildPdf(exportCtx, result);
    const name = fileName(report.id, filters, format);

    await supabase.rpc("log_action", {
      p_action: "EXPORT",
      p_table: "reports",
      p_record: null,
      p_description: `Exportou relatório ${report.title} (${format === "xlsx" ? "Excel" : "PDF"}) — ${from} a ${to}, ${result.rows.length} linha(s)`,
    });

    return new Response(new Uint8Array(file), {
      status: 200,
      headers: {
        "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Content-Length": String(file.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[reports] falha ao gerar", reportId, e);
    return json(500, "Não foi possível gerar o relatório. Tente novamente.");
  }
}
