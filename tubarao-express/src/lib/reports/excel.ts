import "server-only";
import ExcelJS from "exceljs";
import { fmtDateTime } from "@/lib/format";
import { loadLogo } from "./assets";
import { filtersText, formatCell, isNumericType, periodText, type ExportContext } from "./format";
import type { ColumnType, ReportResult } from "./types";

const RED = "FFE30613";
const BLACK = "FF0A0A0B";
const ZEBRA = "FFF4F4F5";
const GRAY = "FF71717A";
const BORDER = "FFE4E4E7";

const NUM_FMT: Partial<Record<ColumnType, string>> = {
  money: '"R$" #,##0.00;[Red]-"R$" #,##0.00',
  money4: '"R$" #,##0.0000',
  km: '#,##0 "km"',
  number: "#,##0",
  decimal: "#,##0.00",
  liters: '#,##0.00 "L"',
  percent: "0.0%",
  date: "dd/mm/yyyy",
  datetime: "dd/mm/yyyy hh:mm",
};

/** Converte para Date com o horário "de parede" de Brasília (Excel não tem fuso). */
function toExcelDate(type: ColumnType, v: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(v));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const hour = g("hour") === 24 ? 0 : g("hour");
  return type === "date" ? new Date(Date.UTC(g("year"), g("month") - 1, g("day"))) : new Date(Date.UTC(g("year"), g("month") - 1, g("day"), hour, g("minute")));
}

function cellValue(type: ColumnType, v: string | number | null | undefined): ExcelJS.CellValue {
  if (v === null || v === undefined || v === "") return null;
  if (type === "date" || type === "datetime") return toExcelDate(type, String(v));
  if (isNumericType(type) && typeof v === "number") return Math.round(v * 10000) / 10000;
  return String(v);
}

export async function buildExcel(ctx: ExportContext, result: ReportResult): Promise<Buffer> {
  const { report } = ctx;
  const cols = report.columns;
  const nCols = Math.max(cols.length, 4);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Tubarão Express · Gestão de Frotas";
  wb.company = ctx.companyName;
  wb.title = report.title;
  wb.created = ctx.issuedAt;

  const ws = wb.addWorksheet(report.title.slice(0, 31), {
    properties: { defaultRowHeight: 18 },
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
    headerFooter: { oddFooter: `&L&8Tubarão Express · Gestão de Frotas — ${ctx.companyName}&R&8Página &P de &N` },
    views: [{ showGridLines: false }],
  });

  // Larguras das colunas (ajustadas ao conteúdo).
  cols.forEach((c, i) => {
    const contentMax = result.rows.slice(0, 2000).reduce((m, r) => Math.max(m, formatCell(c.type, r[c.key]).length), 0);
    const totalLen = result.totals ? formatCell(c.type, result.totals[c.key]).length : 0;
    ws.getColumn(i + 1).width = Math.min(50, Math.max(10, c.label.length + 3, contentMax + 2, totalLen + 2, c.width ?? 0));
  });

  // Faixa preta com o logo.
  for (let r = 1; r <= 3; r++) {
    ws.getRow(r).height = 20;
    for (let c = 1; c <= nCols; c++) ws.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLACK } };
  }
  const logo = await loadLogo();
  if (logo) {
    const id = wb.addImage({ buffer: logo as unknown as ExcelJS.Buffer, extension: "png" });
    ws.addImage(id, { tl: { col: 0.1, row: 0.25 }, ext: { width: 200, height: 50 }, editAs: "oneCell" });
  }
  const rightStart = Math.max(2, nCols - 3);
  ws.mergeCells(2, rightStart, 2, nCols);
  ws.mergeCells(3, rightStart, 3, nCols);
  Object.assign(ws.getCell(2, rightStart), {
    value: ctx.companyName,
    font: { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } },
    alignment: { horizontal: "right", vertical: "middle" },
  });
  Object.assign(ws.getCell(3, rightStart), {
    value: "Gestão de Frotas",
    font: { name: "Calibri", size: 9, color: { argb: "FFA1A1AA" } },
    alignment: { horizontal: "right", vertical: "top" },
  });
  ws.getRow(4).height = 4;
  for (let c = 1; c <= nCols; c++) ws.getCell(4, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: RED } };

  // Título e metadados.
  const meta = (row: number, value: string, font: Partial<ExcelJS.Font>, height = 18) => {
    ws.mergeCells(row, 1, row, nCols);
    const cell = ws.getCell(row, 1);
    cell.value = value;
    cell.font = { name: "Calibri", ...font };
    cell.alignment = { vertical: "middle", wrapText: false };
    ws.getRow(row).height = height;
  };
  meta(6, report.title, { size: 16, bold: true, color: { argb: BLACK } }, 24);
  meta(7, report.description, { size: 10, italic: true, color: { argb: GRAY } });
  meta(8, `${periodText(ctx)}   |   ${filtersText(ctx)}`, { size: 10, color: { argb: "FF3F3F46" } });
  meta(9, `Emitido em ${fmtDateTime(ctx.issuedAt)}${ctx.issuedBy ? ` por ${ctx.issuedBy}` : ""}`, { size: 9, color: { argb: GRAY } });

  // Cabeçalho da tabela.
  const HEADER = 11;
  const header = ws.getRow(HEADER);
  header.height = 24;
  cols.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.label;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: RED } };
    cell.alignment = { vertical: "middle", horizontal: isNumericType(c.type) ? "right" : "left", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: BLACK } } };
  });

  // Linhas.
  let r = HEADER + 1;
  for (const [idx, row] of result.rows.entries()) {
    const xr = ws.getRow(r);
    cols.forEach((c, i) => {
      const cell = xr.getCell(i + 1);
      cell.value = cellValue(c.type, row[c.key]);
      if (NUM_FMT[c.type]) cell.numFmt = NUM_FMT[c.type]!;
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF18181B" } };
      cell.alignment = { vertical: "middle", horizontal: isNumericType(c.type) ? "right" : "left" };
      cell.border = { bottom: { style: "hair", color: { argb: BORDER } } };
      if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA } };
    });
    r++;
  }
  const lastData = r - 1;

  if (!result.rows.length) {
    ws.mergeCells(r, 1, r, nCols);
    Object.assign(ws.getCell(r, 1), {
      value: report.usesPeriod ? "Nenhum registro encontrado no período e filtros selecionados." : "Nenhum registro encontrado para os filtros selecionados.",
      font: { name: "Calibri", size: 10, italic: true, color: { argb: GRAY } },
      alignment: { horizontal: "center" },
    });
    r++;
  } else {
    ws.autoFilter = { from: { row: HEADER, column: 1 }, to: { row: lastData, column: cols.length } };
  }

  // Totais.
  if (result.totals && result.rows.length) {
    const tr = ws.getRow(r);
    tr.height = 20;
    cols.forEach((c, i) => {
      const cell = tr.getCell(i + 1);
      const v = i === 0 ? "TOTAL" : result.totals![c.key];
      cell.value = i === 0 ? "TOTAL" : cellValue(c.type, v as number | null);
      if (i > 0 && NUM_FMT[c.type]) cell.numFmt = NUM_FMT[c.type]!;
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLACK } };
      cell.alignment = { vertical: "middle", horizontal: i > 0 && isNumericType(c.type) ? "right" : "left" };
    });
    r++;
  }

  // Resumo.
  if (result.summary.length) {
    r += 1;
    const labelEnd = Math.max(1, Math.min(2, nCols - 1));
    ws.mergeCells(r, 1, r, labelEnd + 1);
    Object.assign(ws.getCell(r, 1), {
      value: "RESUMO",
      font: { name: "Calibri", size: 11, bold: true, color: { argb: RED } },
      border: { bottom: { style: "thin", color: { argb: RED } } },
    });
    r++;
    for (const s of result.summary) {
      if (labelEnd > 1) ws.mergeCells(r, 1, r, labelEnd);
      Object.assign(ws.getCell(r, 1), { value: s.label, font: { name: "Calibri", size: 10, color: { argb: "FF3F3F46" } } });
      const vc = ws.getCell(r, labelEnd + 1);
      vc.value = cellValue(s.type, s.value);
      if (typeof s.value === "number" && NUM_FMT[s.type]) vc.numFmt = NUM_FMT[s.type]!;
      vc.font = { name: "Calibri", size: 10, bold: true, color: { argb: BLACK } };
      vc.alignment = { horizontal: "right" };
      r++;
    }
  }

  r += 1;
  ws.mergeCells(r, 1, r, nCols);
  Object.assign(ws.getCell(r, 1), {
    value: `Tubarão Express · Gestão de Frotas — ${ctx.companyName}`,
    font: { name: "Calibri", size: 8, color: { argb: GRAY } },
  });

  ws.views = [{ state: "frozen", ySplit: HEADER, xSplit: 0, topLeftCell: `A${HEADER + 1}`, showGridLines: false }];
  ws.pageSetup.printTitlesRow = `${HEADER}:${HEADER}`;

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}
