import type ExcelJS from "exceljs";

export const EXCEL_COLORS = {
  primary: "FF00A4F0",
  primarySoft: "FFE5F6FE",
  muted: "FFEFF3F6",
  warningSoft: "FFFFF3CD",
  border: "FFD1D5DB",
  white: "FFFFFFFF",
  foreground: "FF1F2937",
} as const;

export const EXCEL_MONEY_FORMAT = "#,##0.00";

export const EXCEL_PERCENT_FORMAT = "0.00%";

export function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: EXCEL_COLORS.white } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: EXCEL_COLORS.primary },
  };
  row.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
}

export function styleMutedRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: EXCEL_COLORS.foreground } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: EXCEL_COLORS.muted },
  };
}

export function formatMoneyColumns(
  sheet: ExcelJS.Worksheet,
  columns: Array<string | number>,
) {
  columns.forEach((columnKey) => {
    const column = sheet.getColumn(columnKey);
    column.numFmt = EXCEL_MONEY_FORMAT;
    column.alignment = { ...(column.alignment || {}), horizontal: "right" };
  });
}

export function sanitizeSheetName(name: string) {
  if (!name) return "";
  // Excel sheet names cannot contain * ? : \ / [ ] and are limited to 31 characters
  const clean = name.replace(/[\*\?:\\\/\[\]]/g, "");
  const upper = clean.toUpperCase();
  return upper.length > 31 ? upper.substring(0, 31) : upper;
}
