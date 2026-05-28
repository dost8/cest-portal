import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { generatePDF } from "@/lib/pdf";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import { dbCache } from "@/lib/db-cache";
import { EXCEL_COLORS, EXCEL_MONEY_FORMAT } from "@/lib/excel";
import { exportHeaders, logDataExport } from "@/lib/export-security";
import {
  getFundUtilizationSummaryExportData,
  type FundUtilizationSummaryExportItem,
  type FundUtilizationSummaryExportStats,
} from "@/lib/fund-utilization-data";
import { escapeHtml } from "@/lib/html";

const FUND_UTILIZATION_SUMMARY_PDF_TTL = 5 * 60 * 1000;
const FUND_UTILIZATION_SUMMARY_EXCEL_TTL = 5 * 60 * 1000;
const EXCEL_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CURRENCY_FORMATTER = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCurrency(value: number): string {
  return CURRENCY_FORMATTER.format(value);
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function generateSummaryHTML(
  items: FundUtilizationSummaryExportItem[],
  stats: FundUtilizationSummaryExportStats,
  year: number,
  search?: string,
): string {
  const totalActualPS = items.reduce(
    (sum, item) => sum + item.totalActualPS,
    0,
  );
  const totalActualMOOE = items.reduce(
    (sum, item) => sum + item.totalActualMOOE,
    0,
  );
  const totalActualCO = items.reduce(
    (sum, item) => sum + item.totalActualCO,
    0,
  );

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>CY ${year} Fund Utilization Summary</title>
  <style>
    @page { margin: 15mm 10mm; size: A4 landscape; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.5px;
      color: #000;
      line-height: 1.2;
    }

    .doc-header {
      text-align: center;
      margin-bottom: 18px;
    }
    .doc-header h2 {
      font-size: 11px;
      font-weight: normal;
      text-transform: uppercase;
      margin-bottom: 3px;
    }
    .doc-header h1 {
      font-size: 14px;
      font-weight: bold;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }

    .meta-info {
      margin-bottom: 10px;
      display: table;
      width: 100%;
      font-size: 9px;
    }
    .meta-row { display: table-row; }
    .meta-label {
      display: table-cell;
      font-weight: bold;
      width: 115px;
      padding-bottom: 4px;
    }
    .meta-value {
      display: table-cell;
      padding-bottom: 4px;
      border-bottom: 1px solid #000;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000;
      margin-bottom: 25px;
    }
    th, td {
      border: 1px solid #000;
      padding: 4px 3px;
    }
    th {
      background-color: #fff;
      font-weight: bold;
      text-align: center;
      vertical-align: middle;
      font-size: 8px;
    }
    .text { text-align: left; vertical-align: middle; }
    .center { text-align: center; vertical-align: middle; }
    .number {
      text-align: right;
      font-family: Arial, Helvetica, sans-serif;
      white-space: nowrap;
    }
    .section-header td {
      font-weight: bold;
      background-color: #f4f4f4;
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .subtotal td {
      font-weight: bold;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
    }
    .grand-total td {
      font-weight: bold;
      font-size: 9px;
      border-top: 2px solid #000;
      border-bottom: 1px solid #000;
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .row-total { background-color: #f4f4f4; font-weight: bold; }
  </style>
</head>
<body>
  <div class="doc-header">
    <h2>DEPARTMENT OF SCIENCE AND TECHNOLOGY - EASTERN VISAYAS</h2>
    <h1>CY ${year} FUND UTILIZATION SUMMARY</h1>
  </div>

  <div class="meta-info">
    <div class="meta-row">
      <div class="meta-label">Fiscal Year:</div>
      <div class="meta-value">${year}</div>
      <div style="display: table-cell; width: 40px;"></div>
      <div class="meta-label">Total Records:</div>
      <div class="meta-value">${stats.totalRecords}</div>
    </div>
    <div class="meta-row" style="height: 6px;"></div>
    <div class="meta-row">
      <div class="meta-label">Search Filter:</div>
      <div class="meta-value">${escapeHtml(search || "All records")}</div>
      <div style="display: table-cell; width: 40px;"></div>
      <div class="meta-label">Utilization Rate:</div>
      <div class="meta-value">${formatPercent(stats.weightedUtilization)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th rowspan="2" style="width: 16%;">PROVINCE</th>
        <th rowspan="2" style="width: 9%;">FUND<br/>SOURCE</th>
        <th colspan="4">PLANNED BUDGET</th>
        <th colspan="4">ACTUAL UTILIZATION</th>
        <th rowspan="2" style="width: 8%;">UTILIZATION<br/>RATE</th>
        <th rowspan="2" style="width: 8%;">STATUS</th>
      </tr>
      <tr>
        <th>PS</th>
        <th>MOOE</th>
        <th>CO</th>
        <th class="row-total">TOTAL ALLOTMENT</th>
        <th>PS</th>
        <th>MOOE</th>
        <th>CO</th>
        <th class="row-total">TOTAL UTILIZED</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(
          (item) => `
        <tr>
          <td class="text">${escapeHtml(item.provinceLabel)}</td>
          <td class="center">${escapeHtml(item.fundSource)}</td>
          <td class="number">${formatCurrency(item.totalPlannedPS)}</td>
          <td class="number">${formatCurrency(item.totalPlannedMOOE)}</td>
          <td class="number">${formatCurrency(item.totalPlannedCO)}</td>
          <td class="number row-total">${formatCurrency(item.totalAllotment)}</td>
          <td class="number">${formatCurrency(item.totalActualPS)}</td>
          <td class="number">${formatCurrency(item.totalActualMOOE)}</td>
          <td class="number">${formatCurrency(item.totalActualCO)}</td>
          <td class="number row-total">${formatCurrency(item.totalActual)}</td>
          <td class="center">${formatPercent(item.utilizationRate)}</td>
          <td class="center">${escapeHtml(item.status)}</td>
        </tr>
      `,
        )
        .join("")}
      <tr class="grand-total">
        <td class="text" colspan="2">GRAND TOTAL</td>
        <td class="number">${formatCurrency(stats.totalPlannedPS)}</td>
        <td class="number">${formatCurrency(stats.totalPlannedMOOE)}</td>
        <td class="number">${formatCurrency(stats.totalPlannedCO)}</td>
        <td class="number row-total">${formatCurrency(stats.totalAllotment)}</td>
        <td class="number">${formatCurrency(totalActualPS)}</td>
        <td class="number">${formatCurrency(totalActualMOOE)}</td>
        <td class="number">${formatCurrency(totalActualCO)}</td>
        <td class="number row-total">${formatCurrency(stats.totalActual)}</td>
        <td class="center">${formatPercent(stats.weightedUtilization)}</td>
        <td></td>
      </tr>
    </tbody>
  </table>

  <table>
    <thead>
      <tr>
        <th colspan="2">SUMMARY TOTALS</th>
        <th class="number">AMOUNT / RATE</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="text" colspan="2">Total Allotment</td>
        <td class="number">${formatCurrency(stats.totalAllotment)}</td>
      </tr>
      <tr>
        <td class="text" colspan="2">Personal Services</td>
        <td class="number">${formatCurrency(stats.totalPlannedPS)}</td>
      </tr>
      <tr>
        <td class="text" colspan="2">Maintenance and Other Operating Expenses</td>
        <td class="number">${formatCurrency(stats.totalPlannedMOOE)}</td>
      </tr>
      <tr>
        <td class="text" colspan="2">Capital Outlay</td>
        <td class="number">${formatCurrency(stats.totalPlannedCO)}</td>
      </tr>
      <tr>
        <td class="text" colspan="2">Total Utilized</td>
        <td class="number">${formatCurrency(stats.totalActual)}</td>
      </tr>
      <tr class="subtotal">
        <td class="text" colspan="2">Weighted Utilization Rate</td>
        <td class="number">${formatPercent(stats.weightedUtilization)}</td>
      </tr>
    </tbody>
  </table>
</body>
</html>
`;
}

async function generateSummaryWorkbook(
  items: FundUtilizationSummaryExportItem[],
  stats: FundUtilizationSummaryExportStats,
  year: number,
  search?: string,
) {
  const totalActualPS = items.reduce(
    (sum, item) => sum + item.totalActualPS,
    0,
  );
  const totalActualMOOE = items.reduce(
    (sum, item) => sum + item.totalActualMOOE,
    0,
  );
  const totalActualCO = items.reduce(
    (sum, item) => sum + item.totalActualCO,
    0,
  );
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Fund Utilization Summary", {
    views: [{ state: "frozen", ySplit: 7 }],
  });

  worksheet.columns = [
    { key: "province", width: 22 },
    { key: "fundSource", width: 14 },
    { key: "plannedPS", width: 16 },
    { key: "plannedMOOE", width: 18 },
    { key: "plannedCO", width: 14 },
    { key: "totalAllotment", width: 18 },
    { key: "actualPS", width: 14 },
    { key: "actualMOOE", width: 14 },
    { key: "actualCO", width: 14 },
    { key: "totalUtilized", width: 18 },
    { key: "utilizationRate", width: 16 },
    { key: "status", width: 14 },
  ];

  worksheet.mergeCells("A1:L1");
  worksheet.getCell("A1").value =
    "DEPARTMENT OF SCIENCE AND TECHNOLOGY - REGIONAL OFFICE VIII";
  worksheet.mergeCells("A2:L2");
  worksheet.getCell("A2").value = `CY ${year} FUND UTILIZATION SUMMARY`;
  worksheet.getRow(1).font = { bold: true, size: 11 };
  worksheet.getRow(2).font = { bold: true, size: 14 };
  worksheet.getRow(1).alignment = { horizontal: "center" };
  worksheet.getRow(2).alignment = { horizontal: "center" };

  worksheet.getCell("A4").value = "Fiscal Year:";
  worksheet.getCell("B4").value = year;
  worksheet.getCell("H4").value = "Total Records:";
  worksheet.getCell("I4").value = stats.totalRecords;
  worksheet.getCell("A5").value = "Search Filter:";
  worksheet.getCell("B5").value = search || "All records";
  worksheet.getCell("H5").value = "Utilization Rate:";
  worksheet.getCell("I5").value = stats.weightedUtilization / 100;
  worksheet.getCell("I5").numFmt = "0.0%";
  ["A4", "H4", "A5", "H5"].forEach((cell) => {
    worksheet.getCell(cell).font = { bold: true };
  });

  worksheet.mergeCells("A7:A8");
  worksheet.mergeCells("B7:B8");
  worksheet.mergeCells("C7:F7");
  worksheet.mergeCells("G7:J7");
  worksheet.mergeCells("K7:K8");
  worksheet.mergeCells("L7:L8");
  worksheet.getCell("A7").value = "PROVINCE";
  worksheet.getCell("B7").value = "FUND SOURCE";
  worksheet.getCell("C7").value = "PLANNED BUDGET";
  worksheet.getCell("G7").value = "ACTUAL UTILIZATION";
  worksheet.getCell("K7").value = "UTILIZATION RATE";
  worksheet.getCell("L7").value = "STATUS";
  worksheet.getRow(8).values = [
    undefined,
    undefined,
    undefined,
    "PS",
    "MOOE",
    "CO",
    "TOTAL ALLOTMENT",
    "PS",
    "MOOE",
    "CO",
    "TOTAL UTILIZED",
  ];

  const headerFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: EXCEL_COLORS.primary },
  };
  const border = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };

  for (let rowNumber = 7; rowNumber <= 8; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    row.font = { bold: true, color: { argb: EXCEL_COLORS.white } };
    row.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    row.eachCell((cell) => {
      cell.fill = headerFill;
      cell.border = border;
    });
  }

  items.forEach((item) => {
    const row = worksheet.addRow({
      province: item.provinceLabel,
      fundSource: item.fundSource,
      plannedPS: item.totalPlannedPS,
      plannedMOOE: item.totalPlannedMOOE,
      plannedCO: item.totalPlannedCO,
      totalAllotment: item.totalAllotment,
      actualPS: item.totalActualPS,
      actualMOOE: item.totalActualMOOE,
      actualCO: item.totalActualCO,
      totalUtilized: item.totalActual,
      utilizationRate: item.utilizationRate / 100,
      status: item.status,
    });
    row.eachCell((cell, columnNumber) => {
      cell.border = border;
      if (columnNumber >= 3 && columnNumber <= 10)
        cell.numFmt = EXCEL_MONEY_FORMAT;
      if (columnNumber === 11) cell.numFmt = "0.0%";
      if (columnNumber === 1) cell.alignment = { horizontal: "left" };
      else
        cell.alignment = {
          horizontal: columnNumber === 12 ? "center" : "right",
        };
    });
  });

  const grandTotalRow = worksheet.addRow([
    "GRAND TOTAL",
    "",
    stats.totalPlannedPS,
    stats.totalPlannedMOOE,
    stats.totalPlannedCO,
    stats.totalAllotment,
    totalActualPS,
    totalActualMOOE,
    totalActualCO,
    stats.totalActual,
    stats.weightedUtilization / 100,
    "",
  ]);
  worksheet.mergeCells(`A${grandTotalRow.number}:B${grandTotalRow.number}`);
  grandTotalRow.font = { bold: true, color: { argb: EXCEL_COLORS.white } };
  grandTotalRow.eachCell((cell, columnNumber) => {
    cell.border = border;
    cell.fill = headerFill;
    if (columnNumber >= 3 && columnNumber <= 10)
      cell.numFmt = EXCEL_MONEY_FORMAT;
    if (columnNumber === 11) cell.numFmt = "0.0%";
  });

  const summaryStartRow = grandTotalRow.number + 3;
  worksheet.mergeCells(`A${summaryStartRow}:K${summaryStartRow}`);
  worksheet.getCell(`A${summaryStartRow}`).value = "SUMMARY TOTALS";
  worksheet.getCell(`L${summaryStartRow}`).value = "AMOUNT / RATE";
  worksheet.getRow(summaryStartRow).font = {
    bold: true,
    color: { argb: EXCEL_COLORS.white },
  };
  worksheet.getRow(summaryStartRow).eachCell((cell) => {
    cell.fill = headerFill;
    cell.border = border;
  });

  const summaryRows: Array<[string, number, string]> = [
    ["Total Allotment", stats.totalAllotment, EXCEL_MONEY_FORMAT],
    ["Personal Services", stats.totalPlannedPS, EXCEL_MONEY_FORMAT],
    [
      "Maintenance and Other Operating Expenses",
      stats.totalPlannedMOOE,
      EXCEL_MONEY_FORMAT,
    ],
    ["Capital Outlay", stats.totalPlannedCO, EXCEL_MONEY_FORMAT],
    ["Total Utilized", stats.totalActual, EXCEL_MONEY_FORMAT],
    ["Weighted Utilization Rate", stats.weightedUtilization / 100, "0.0%"],
  ];

  summaryRows.forEach(([label, value, numberFormat]) => {
    const row = worksheet.addRow([
      label,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      value,
    ]);
    worksheet.mergeCells(`A${row.number}:K${row.number}`);
    row.eachCell((cell) => {
      cell.border = border;
    });
    row.getCell(12).numFmt = numberFormat;
    if (label === "Weighted Utilization Rate") row.font = { bold: true };
  });

  worksheet.getCell(`A${summaryStartRow + summaryRows.length + 2}`).value =
    `Generated on ${new Date().toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })} | CEST Portal - DOST Eastern Visayas`;

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const yearParam = searchParams.get("year");
  const provinceParam = searchParams.get("province")?.trim() || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const format = searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";
  const parsedYear = yearParam
    ? Number.parseInt(yearParam, 10)
    : new Date().getFullYear();
  const year = Number.isNaN(parsedYear) ? new Date().getFullYear() : parsedYear;
  const scopedProvince = getScopedProvince(session.user as any);
  const { items, stats } = await getFundUtilizationSummaryExportData({
    scopedProvince,
    province: provinceParam,
    year,
    search,
  });

  if (items.length === 0) {
    return NextResponse.json(
      { error: "No records found for the specified year" },
      { status: 404 },
    );
  }

  try {
    if (format === "xlsx") {
      const excelBuffer = await dbCache.get(
        `fundUtilization:export:summaryExcel:v1:${JSON.stringify({
          year,
          scopedProvince: scopedProvince ?? null,
          province: provinceParam ?? null,
          search: search ?? null,
        })}`,
        () => generateSummaryWorkbook(items, stats, year, search),
        FUND_UTILIZATION_SUMMARY_EXCEL_TTL,
      );

      await logDataExport(
        req,
        session.user as any,
        "fund-utilization-summary-xlsx",
        {
          year,
          province: provinceParam ?? null,
          rowCount: items.length,
        },
      );

      return new NextResponse(excelBuffer as unknown as BodyInit, {
        headers: exportHeaders(
          EXCEL_CONTENT_TYPE,
          `Fund_Utilization_Summary_FY${year}.xlsx`,
        ),
      });
    }

    const pdfBuffer = await dbCache.get(
      `fundUtilization:export:summaryPdf:v6:${JSON.stringify({
        year,
        scopedProvince: scopedProvince ?? null,
        province: provinceParam ?? null,
        search: search ?? null,
      })}`,
      async () => {
        const html = generateSummaryHTML(items, stats, year, search);
        return generatePDF(html, true, false, {
          margin: { top: "15mm", bottom: "15mm", left: "10mm", right: "10mm" },
        });
      },
      FUND_UTILIZATION_SUMMARY_PDF_TTL,
    );

    await logDataExport(
      req,
      session.user as any,
      "fund-utilization-summary-pdf",
      {
        year,
        province: provinceParam ?? null,
        rowCount: items.length,
      },
    );

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      headers: exportHeaders(
        "application/pdf",
        `Fund_Utilization_Summary_FY${year}.pdf`,
      ),
    });
  } catch (error) {
    logger.error("PDF generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate PDF" },
      { status: 500 },
    );
  }
}
