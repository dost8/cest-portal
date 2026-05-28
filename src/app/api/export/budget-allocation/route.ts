import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  EXCEL_MONEY_FORMAT,
  formatMoneyColumns,
  sanitizeSheetName,
} from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { dbCache } from "@/lib/db-cache";
import { exportHeaders, logDataExport } from "@/lib/export-security";
import { drawJsPdfLetterhead } from "@/lib/jspdf-letterhead";
import {
  getBudgetExportData,
  type BudgetExportRow,
  type BudgetExportSummary,
} from "@/lib/budget-data";

const BUDGET_EXPORT_FILE_TTL = 5 * 60 * 1000;
const PDF_CURRENCY_FORMATTER = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPdfCurrency(value: number) {
  return `PHP ${PDF_CURRENCY_FORMATTER.format(value)}`;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.BUDGET_VIEW)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") || "xlsx") as "xlsx" | "pdf";
  const year = searchParams.get("year");
  const search = searchParams.get("search") || undefined;
  const minBudget = searchParams.get("minBudget");
  const maxBudget = searchParams.get("maxBudget");
  const utilizationRate = searchParams.get("utilizationRate");
  const scopedProvince = getScopedProvince(session.user as any);

  const parsedYear = year && year !== "all" ? Number.parseInt(year, 10) : null;
  const parsedMinBudget = minBudget ? Number.parseFloat(minBudget) : null;
  const parsedMaxBudget = maxBudget ? Number.parseFloat(maxBudget) : null;
  const { items, summary } = await getBudgetExportData({
    scopedProvince,
    year: Number.isNaN(parsedYear as number) ? null : parsedYear,
    search,
    minBudget: Number.isNaN(parsedMinBudget as number) ? null : parsedMinBudget,
    maxBudget: Number.isNaN(parsedMaxBudget as number) ? null : parsedMaxBudget,
    utilizationFilter: utilizationRate,
  });
  const exportKey = JSON.stringify({
    scopedProvince,
    year: Number.isNaN(parsedYear as number) ? null : parsedYear,
    search: search ?? null,
    minBudget: Number.isNaN(parsedMinBudget as number) ? null : parsedMinBudget,
    maxBudget: Number.isNaN(parsedMaxBudget as number) ? null : parsedMaxBudget,
    utilizationRate,
  });

  if (format === "pdf") {
    return generatePDF(req, session.user as any, items, summary, exportKey);
  }

  return generateExcel(req, session.user as any, items, summary, exportKey);
}

export async function buildBudgetExportExcelBuffer(
  items: BudgetExportRow[],
  summary: BudgetExportSummary,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sanitizeSheetName("Budget Allocation"));
  const summarySheet = workbook.addWorksheet(sanitizeSheetName("Summary"));

  summarySheet.addRows([
    ["Budget Allocation Summary"],
    ["Generated:", new Date().toLocaleString()],
    [],
    ["Total Allotted:", summary.totalAllotted],
    ["Total Utilized:", summary.totalUtilized],
    ["Utilization Rate:", `${summary.utilizationRate.toFixed(1)}%`],
    ["Total DOST8 Investment:", summary.totalInvested],
    ["Total Counterpart:", summary.totalCounterpart],
    ["Total Records:", summary.totalItems],
  ]);

  summarySheet.getRow(1).font = { bold: true, size: 16 };
  summarySheet.getRow(4).font = { bold: true };
  summarySheet.getColumn(1).width = 25;
  summarySheet.getColumn(2).width = 20;
  [4, 5, 7, 8].forEach((rowNumber) => {
    summarySheet.getCell(`B${rowNumber}`).numFmt = EXCEL_MONEY_FORMAT;
  });

  sheet.columns = [
    { header: "Province", key: "province", width: 18 },
    { header: "Year", key: "year", width: 8 },
    { header: "Leverage Fund", key: "leverageFund", width: 16 },
    { header: "Allotted", key: "allotted", width: 16 },
    { header: "CII/GIA", key: "ciiGia", width: 16 },
    { header: "DOST8 Invested", key: "dostInvested", width: 16 },
    { header: "Actual Utilized", key: "actualUtilized", width: 16 },
    { header: "Utilization Rate", key: "utilizationRate", width: 16 },
    { header: "Variance", key: "variance", width: 16 },
    { header: "Counterpart", key: "counterpart", width: 16 },
    { header: "CEST 2.0", key: "cest2", width: 16 },
    { header: "Others", key: "others", width: 16 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF00A4F0" },
  };
  formatMoneyColumns(sheet, [
    "leverageFund",
    "allotted",
    "ciiGia",
    "dostInvested",
    "actualUtilized",
    "counterpart",
    "cest2",
    "others",
  ]);

  sheet.addRows(
    items.map((item) => ({
      province: item.provinceLabel,
      year: item.year,
      leverageFund: item.leverageFund,
      allotted: item.allotted,
      ciiGia: item.ciiGia,
      dostInvested: item.dostInvested,
      actualUtilized: item.actualUtilized,
      utilizationRate: `${item.utilizationRate.toFixed(1)}%`,
      variance: `${item.variance.toFixed(1)}%`,
      counterpart: item.counterpart,
      cest2: item.cest2,
      others: item.others,
    })),
  );

  const totalRow = sheet.addRow({
    province: "TOTAL",
    year: "",
    leverageFund: summary.totalLeverageFund,
    allotted: summary.totalAllotted,
    ciiGia: summary.totalCiiGia,
    dostInvested: summary.totalInvested,
    actualUtilized: summary.totalUtilized,
    utilizationRate: `${summary.utilizationRate.toFixed(1)}%`,
    variance: `${summary.variance.toFixed(1)}%`,
    counterpart: summary.totalCounterpart,
    cest2: summary.totalCest2,
    others: summary.totalOthers,
  });
  totalRow.font = { bold: true };
  totalRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E7EB" },
  };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function buildBudgetExportPdfBuffer(
  items: BudgetExportRow[],
  summary: BudgetExportSummary,
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const generatedAt = new Date().toLocaleString();
  const startY = drawJsPdfLetterhead(doc);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(18);
  doc.text("Budget Allocation Report", 14, startY);

  doc.setFontSize(12);
  doc.text(
    [`Generated: ${generatedAt}`, `Total Records: ${summary.totalItems}`],
    14,
    startY + 10,
  );

  doc.setFontSize(14);
  doc.text("Summary", 14, startY + 35);
  doc.setFontSize(10);
  doc.text(
    [
      `Total Allotted: ${formatPdfCurrency(summary.totalAllotted)}`,
      `Total Utilized: ${formatPdfCurrency(summary.totalUtilized)}`,
      `Utilization Rate: ${summary.utilizationRate.toFixed(1)}%`,
      `Total DOST8 Investment: ${formatPdfCurrency(summary.totalInvested)}`,
      `Total Counterpart: ${formatPdfCurrency(summary.totalCounterpart)}`,
    ],
    14,
    startY + 45,
  );

  const tableData = items.map((item) => [
    item.provinceLabel,
    item.year.toString(),
    formatPdfCurrency(item.allotted),
    formatPdfCurrency(item.dostInvested),
    formatPdfCurrency(item.actualUtilized),
    `${item.utilizationRate.toFixed(1)}%`,
  ]);

  autoTable(doc, {
    head: [
      [
        "Province",
        "Year",
        "Allotted",
        "DOST8 Invested",
        "Actual Utilized",
        "Utilization Rate",
      ],
    ],
    body: tableData,
    startY: startY + 85,
    margin: { top: startY + 5 },
    theme: "grid",
    styles: { fontSize: 8, textColor: [0, 0, 0], lineColor: [0, 0, 0] },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) drawJsPdfLetterhead(doc);
    },
  });

  return Buffer.from(doc.output("arraybuffer"));
}

async function generateExcel(
  req: NextRequest,
  user: any,
  items: BudgetExportRow[],
  summary: BudgetExportSummary,
  exportKey: string,
) {
  const buffer = await dbCache.get(
    `budget:export:file:xlsx:${exportKey}`,
    () => buildBudgetExportExcelBuffer(items, summary),
    BUDGET_EXPORT_FILE_TTL,
  );
  await logDataExport(req, user, "budget-allocation-xlsx", {
    rowCount: items.length,
    totalItems: summary.totalItems,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `budget-allocation-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}

async function generatePDF(
  req: NextRequest,
  user: any,
  items: BudgetExportRow[],
  summary: BudgetExportSummary,
  exportKey: string,
) {
  const buffer = await dbCache.get(
    `budget:export:file:pdf:v2:${exportKey}`,
    () => Promise.resolve(buildBudgetExportPdfBuffer(items, summary)),
    BUDGET_EXPORT_FILE_TTL,
  );
  await logDataExport(req, user, "budget-allocation-pdf", {
    rowCount: items.length,
    totalItems: summary.totalItems,
  });
  return new NextResponse(buffer, {
    headers: exportHeaders(
      "application/pdf",
      `budget-allocation-${new Date().toISOString().split("T")[0]}.pdf`,
    ),
  });
}
