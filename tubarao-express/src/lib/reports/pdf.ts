import "server-only";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { fmtDateTime } from "@/lib/format";
import { loadLogo } from "./assets";
import { filtersText, formatCell, isNumericType, periodText, type ExportContext } from "./format";
import type { ReportResult } from "./types";

type RGB = [number, number, number];
const RED: RGB = [227, 6, 19];
const BLACK: RGB = [10, 10, 11];
const INK700: RGB = [63, 63, 70];
const INK500: RGB = [113, 113, 122];
const INK100: RGB = [244, 244, 245];
const INK200: RGB = [228, 228, 231];

const W = 297;
const H = 210;
const M = 10; // margem lateral
const BAND = 20;

export async function buildPdf(ctx: ExportContext, result: ReportResult): Promise<Buffer> {
  const { report } = ctx;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: report.title, author: "Tubarão Express · Gestão de Frotas", subject: ctx.companyName, creator: "Tubarão Express" });
  const logo = await loadLogo();

  // Título e metadados (1ª página).
  let y = BAND + 10;
  doc.setTextColor(...BLACK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(report.title, M, y);
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...INK500);
  doc.text(report.description, M, y);
  y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(...INK700);
  doc.setFont("helvetica", "bold");
  const period = periodText(ctx);
  doc.text(period, M, y);
  const pw = doc.getTextWidth(period);
  doc.setFont("helvetica", "normal");
  doc.text(`   |   ${filtersText(ctx)}`, M + pw, y);
  y += 4.5;
  doc.setTextColor(...INK500);
  doc.setFontSize(7.5);
  doc.text(`Emitido em ${fmtDateTime(ctx.issuedAt)}${ctx.issuedBy ? ` por ${ctx.issuedBy}` : ""}`, M, y);
  y += 4;

  const cols = report.columns;
  // Números, datas e textos curtos não quebram linha; textos longos absorvem o espaço restante.
  const columnStyles = Object.fromEntries(
    cols.map((c, i) => [
      i,
      {
        halign: isNumericType(c.type) ? ("right" as const) : ("left" as const),
        cellWidth: c.type !== "text" || (c.width ?? 0) <= 12 ? ("wrap" as const) : ("auto" as const),
      },
    ]),
  );
  const body = result.rows.map((r) => cols.map((c) => formatCell(c.type, r[c.key])));
  const foot =
    result.totals && result.rows.length
      ? [cols.map((c, i) => (i === 0 ? "TOTAL" : result.totals![c.key] === undefined ? "" : formatCell(c.type, result.totals![c.key])))]
      : undefined;

  autoTable(doc, {
    startY: y,
    margin: { top: BAND + 7, left: M, right: M, bottom: 16 },
    head: [cols.map((c) => c.label)],
    body: body.length
      ? body
      : [[{ content: report.usesPeriod ? "Nenhum registro encontrado no período e filtros selecionados." : "Nenhum registro encontrado para os filtros selecionados.", colSpan: cols.length, styles: { halign: "center", fontStyle: "italic", textColor: INK500 } }]],
    foot,
    showFoot: "lastPage",
    showHead: "everyPage",
    theme: "plain",
    styles: { font: "helvetica", fontSize: 7.3, cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 }, textColor: [24, 24, 27], lineColor: INK200, overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: RED, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 7.5, lineWidth: { bottom: 0.6 }, lineColor: BLACK },
    bodyStyles: { lineWidth: { bottom: 0.1 } },
    alternateRowStyles: { fillColor: INK100 },
    footStyles: { fillColor: BLACK, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 7.5 },
    columnStyles,
    didParseCell: (data) => {
      if (data.section !== "body" || !body.length) data.cell.styles.halign = columnStyles[data.column.index]?.halign ?? "left";
      if (data.section === "foot" && data.column.index === 0) data.cell.styles.halign = "left";
    },
  });

  // Resumo em cartões ao final.
  if (result.summary.length) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let sy = ((doc as any).lastAutoTable?.finalY ?? y) + 8;
    const perRow = result.summary.length <= 4 ? result.summary.length : 3;
    const gap = 4;
    const bw = (W - 2 * M - gap * (perRow - 1)) / perRow;
    const bh = 13;
    const needed = 7 + Math.ceil(result.summary.length / perRow) * (bh + gap);
    if (sy + needed > H - 18) {
      doc.addPage();
      sy = BAND + 10;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...RED);
    doc.text("RESUMO", M, sy);
    doc.setDrawColor(...RED);
    doc.setLineWidth(0.4);
    doc.line(M, sy + 1.5, M + 22, sy + 1.5);
    sy += 5;
    result.summary.forEach((s, i) => {
      const x = M + (i % perRow) * (bw + gap);
      const by = sy + Math.floor(i / perRow) * (bh + gap);
      doc.setFillColor(...INK100);
      doc.setDrawColor(...INK200);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, by, bw, bh, 1.5, 1.5, "FD");
      doc.setFillColor(...RED);
      doc.rect(x, by, 1.2, bh, "F");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...INK500);
      doc.text(s.label.toUpperCase(), x + 4, by + 4.8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...BLACK);
      doc.text(formatCell(s.type, s.value), x + 4, by + 10.3);
    });
  }

  // Faixa superior e rodapé em todas as páginas.
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFillColor(...BLACK);
    doc.rect(0, 0, W, BAND, "F");
    doc.setFillColor(...RED);
    doc.rect(0, BAND, W, 1.2, "F");
    if (logo) doc.addImage(logo, "PNG", M - 1, 4, 48, 12, "logo", "FAST");
    else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text("TUBARÃO EXPRESS", M, 12.5);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(ctx.companyName, W - M, 9.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(161, 161, 170);
    doc.text(p === 1 ? "Relatório gerencial" : report.title, W - M, 14.5, { align: "right" });

    doc.setDrawColor(...INK200);
    doc.setLineWidth(0.2);
    doc.line(M, H - 11, W - M, H - 11);
    doc.setFontSize(7.5);
    doc.setTextColor(...INK500);
    doc.setFont("helvetica", "bold");
    doc.text("Tubarão Express · Gestão de Frotas", M, H - 6.5);
    const lw = doc.getTextWidth("Tubarão Express · Gestão de Frotas");
    doc.setFont("helvetica", "normal");
    doc.text(`  ·  ${ctx.companyName}`, M + lw, H - 6.5);
    doc.text(`Emitido em ${fmtDateTime(ctx.issuedAt)}`, W / 2, H - 6.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.text(`Página ${p} de ${total}`, W - M, H - 6.5, { align: "right" });
  }

  return Buffer.from(doc.output("arraybuffer"));
}
