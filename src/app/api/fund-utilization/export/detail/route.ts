import { auth } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { generatePDF } from "@/lib/pdf";
import { dbCache } from "@/lib/db-cache";
import {
  CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
  parseCashProgramSignatoryMap,
  resolveCashProgramSignatories,
  type CashProgramSignatories,
} from "@/lib/cash-program-config";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import { getSystemSettingValue } from "@/lib/system-settings";
import { exportHeaders, logDataExport } from "@/lib/export-security";
import {
  getFundUtilizationDetailExportData,
  type FundUtilizationDetailExportData,
  type FundUtilizationExpenditureExportRow,
} from "@/lib/fund-utilization-data";
import { escapeHtml } from "@/lib/html";

const FUND_UTILIZATION_DETAIL_PDF_TTL = 5 * 60 * 1000;
const CURRENCY_FORMATTER = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCurrency(value: number): string {
  return CURRENCY_FORMATTER.format(value);
}

function emptyTotals() {
  return {
    totalAllotment: 0,
    plannedJan: 0,
    plannedFeb: 0,
    plannedMar: 0,
    plannedQ1: 0,
    plannedApr: 0,
    plannedMay: 0,
    plannedJun: 0,
    plannedQ2: 0,
    plannedJul: 0,
    plannedAug: 0,
    plannedSep: 0,
    plannedQ3: 0,
    plannedOct: 0,
    plannedNov: 0,
    plannedDec: 0,
    plannedQ4: 0,
    plannedTotal: 0,
  };
}

function generateHTMLReport(
  item: FundUtilizationDetailExportData,
  signatories: CashProgramSignatories,
): string {
  const communityBasedExpenditures = item.communityBasedExpenditures ?? [];
  const communityBasedTotals = item.communityBasedTotals ?? emptyTotals();
  const renderExpenditureRows = (
    expenditures: FundUtilizationExpenditureExportRow[] = [],
    indent: number = 0,
  ) => {
    return expenditures
      .map(
        (exp) => `
      <tr>
        <td class="item-label" style="padding-left: ${indent * 15 + 4}px;">${escapeHtml(exp.description)}</td>
        <td class="number">${formatCurrency(exp.totalAllotment)}</td>
        <td class="number">${formatCurrency(exp.plannedJan)}</td>
        <td class="number">${formatCurrency(exp.plannedFeb)}</td>
        <td class="number">${formatCurrency(exp.plannedMar)}</td>
        <td class="number quarter-total">${formatCurrency(exp.plannedQ1)}</td>
        <td class="number">${formatCurrency(exp.plannedApr)}</td>
        <td class="number">${formatCurrency(exp.plannedMay)}</td>
        <td class="number">${formatCurrency(exp.plannedJun)}</td>
        <td class="number quarter-total">${formatCurrency(exp.plannedQ2)}</td>
        <td class="number">${formatCurrency(exp.plannedJul)}</td>
        <td class="number">${formatCurrency(exp.plannedAug)}</td>
        <td class="number">${formatCurrency(exp.plannedSep)}</td>
        <td class="number quarter-total">${formatCurrency(exp.plannedQ3)}</td>
        <td class="number">${formatCurrency(exp.plannedOct)}</td>
        <td class="number">${formatCurrency(exp.plannedNov)}</td>
        <td class="number">${formatCurrency(exp.plannedDec)}</td>
        <td class="number quarter-total">${formatCurrency(exp.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(exp.plannedTotal)}</td>
      </tr>
    `,
      )
      .join("");
  };

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>CY ${item.year} Monthly Cash Program - ${escapeHtml(item.province)}</title>
  <style>
    @page { margin: 15mm 10mm; size: A4 landscape; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.5px;
      color: #000;
      line-height: 1.2;
    }

    /* Document Header */
    .doc-header {
      text-align: center;
      margin-bottom: 20px;
      position: relative;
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
      margin-bottom: 12px;
      letter-spacing: 0.5px;
    }

    /* Meta Information */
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
      width: 140px;
      padding-bottom: 4px;
    }
    .meta-value {
      display: table-cell;
      padding-bottom: 4px; border-bottom: 1px solid #000;
    }

    /* Main Table */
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
    .quarter-header { font-weight: bold; text-align: center; }

    /* Cell Alignment & Formatting */
    .item-label { text-align: left; vertical-align: middle; }
    .number {
      text-align: right;
      font-family: Arial, Helvetica, sans-serif;
      white-space: nowrap;
      min-width: 45px;
    }

    /* Hierarchical Highlights */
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

    /* Sub-columns differentiation */
    .quarter-total { background-color: #fbfbfb; font-weight: bold; }
    .row-total { background-color: #f4f4f4; font-weight: bold; }

    /* Signatures Section */
    .signatures-container {
      width: 100%;
      display: table;
      margin-top: 40px;
    }
    .signature-box {
      display: table-cell;
      width: 50%;
      vertical-align: top;
    }
    .signature-title {
      margin-bottom: 35px;
      font-size: 9px;
    }
    .signature-line-container {
      display: inline-block;
      min-width: 220px;
    }
    .signature-name {
      font-weight: bold;
      font-size: 10px;
      text-align: center;
      text-transform: uppercase;
      border-bottom: 1px solid #000;
      padding-bottom: 2px;
      margin-bottom: 3px;
    }
    .signature-role {
      text-align: center;
      font-size: 9px;
    }

  </style>
</head>
<body>
  <div class="doc-header">
    <h2>DEPARTMENT OF SCIENCE AND TECHNOLOGY - EASTERN VISAYAS</h2>
    <h1>CY ${item.year} MONTHLY CASH PROGRAM</h1>
  </div>

  <div class="meta-info">
    <div class="meta-row">
      <div class="meta-label">Implementing Office:</div>
      <div class="meta-value">${escapeHtml(item.implementingOffice || `${item.provinceLabel} Office`)}</div>
      <div style="display: table-cell; width: 40px;"></div>
      <div class="meta-label" style="width: 110px;">Program/Fund Source:</div>
      <div class="meta-value">${escapeHtml(item.fundSource)} ${item.year}</div>
    </div>
    ${
      item.projectTitle
        ? `
    <div class="meta-row" style="height: 6px;"></div>
    <div class="meta-row">
      <div class="meta-label">Project Title:</div>
      <div class="meta-value" style="display: table-cell; colspan: 4;">${escapeHtml(item.projectTitle)}</div>
    </div>
    `
        : ""
    }
  </div>

  <table>
    <thead>
      <tr>
        <th rowspan="2" style="width: 22%; min-width: 160px;">ITEM OF EXPENDITURES</th>
        <th rowspan="2">TOTAL<br/>ALLOTMENT<br/>FY ${item.year}</th>
        <th colspan="4" class="quarter-header">QUARTER 1</th>
        <th colspan="4" class="quarter-header">QUARTER 2</th>
        <th colspan="4" class="quarter-header">QUARTER 3</th>
        <th colspan="4" class="quarter-header">QUARTER 4</th>
        <th rowspan="2">FULL<br/>YEAR<br/>TOTAL</th>
      </tr>
      <tr>
        <th>JAN</th><th>FEB</th><th>MAR</th><th class="quarter-total">Q1 TOTAL</th>
        <th>APR</th><th>MAY</th><th>JUN</th><th class="quarter-total">Q2 TOTAL</th>
        <th>JUL</th><th>AUG</th><th>SEP</th><th class="quarter-total">Q3 TOTAL</th>
        <th>OCT</th><th>NOV</th><th>DEC</th><th class="quarter-total">Q4 TOTAL</th>
      </tr>
    </thead>
    <tbody>
      <tr class="section-header">
        <td colspan="19">I. Personal Services (PS)</td>
      </tr>
      ${renderExpenditureRows(item.psExpenditures, 1)}
      <tr class="subtotal">
        <td style="text-align: right; padding-right: 10px;">Sub-Total for PS</td>
        <td class="number">${formatCurrency(item.psTotals.totalAllotment)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedJan)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedFeb)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedMar)}</td>
        <td class="number quarter-total">${formatCurrency(item.psTotals.plannedQ1)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedApr)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedMay)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedJun)}</td>
        <td class="number quarter-total">${formatCurrency(item.psTotals.plannedQ2)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedJul)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedAug)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedSep)}</td>
        <td class="number quarter-total">${formatCurrency(item.psTotals.plannedQ3)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedOct)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedNov)}</td>
        <td class="number">${formatCurrency(item.psTotals.plannedDec)}</td>
        <td class="number quarter-total">${formatCurrency(item.psTotals.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(item.psTotals.plannedTotal)}</td>
      </tr>

      <tr class="section-header">
        <td colspan="19">II. Maintenance and Other Operating Expenses (MOOE)</td>
      </tr>
      ${renderExpenditureRows(item.mooeExpenditures, 1)}
      <tr class="subtotal">
        <td style="text-align: right; padding-right: 10px;">Sub-Total for MOOE</td>
        <td class="number">${formatCurrency(item.mooeTotals.totalAllotment)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedJan)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedFeb)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedMar)}</td>
        <td class="number quarter-total">${formatCurrency(item.mooeTotals.plannedQ1)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedApr)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedMay)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedJun)}</td>
        <td class="number quarter-total">${formatCurrency(item.mooeTotals.plannedQ2)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedJul)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedAug)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedSep)}</td>
        <td class="number quarter-total">${formatCurrency(item.mooeTotals.plannedQ3)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedOct)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedNov)}</td>
        <td class="number">${formatCurrency(item.mooeTotals.plannedDec)}</td>
        <td class="number quarter-total">${formatCurrency(item.mooeTotals.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(item.mooeTotals.plannedTotal)}</td>
      </tr>

      <tr class="section-header">
        <td colspan="19">III. Capital Outlay (CO)</td>
      </tr>
      ${renderExpenditureRows(item.coExpenditures, 1)}
      <tr class="subtotal">
        <td style="text-align: right; padding-right: 10px;">Sub-Total for CO</td>
        <td class="number">${formatCurrency(item.coTotals.totalAllotment)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedJan)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedFeb)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedMar)}</td>
        <td class="number quarter-total">${formatCurrency(item.coTotals.plannedQ1)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedApr)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedMay)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedJun)}</td>
        <td class="number quarter-total">${formatCurrency(item.coTotals.plannedQ2)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedJul)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedAug)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedSep)}</td>
        <td class="number quarter-total">${formatCurrency(item.coTotals.plannedQ3)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedOct)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedNov)}</td>
        <td class="number">${formatCurrency(item.coTotals.plannedDec)}</td>
        <td class="number quarter-total">${formatCurrency(item.coTotals.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(item.coTotals.plannedTotal)}</td>
      </tr>

      <tr class="section-header">
        <td colspan="19">IV. Community-Based</td>
      </tr>
      ${renderExpenditureRows(communityBasedExpenditures, 1)}
      <tr class="subtotal">
        <td style="text-align: right; padding-right: 10px;">Sub-Total for Community-Based</td>
        <td class="number">${formatCurrency(communityBasedTotals.totalAllotment)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedJan)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedFeb)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedMar)}</td>
        <td class="number quarter-total">${formatCurrency(communityBasedTotals.plannedQ1)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedApr)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedMay)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedJun)}</td>
        <td class="number quarter-total">${formatCurrency(communityBasedTotals.plannedQ2)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedJul)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedAug)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedSep)}</td>
        <td class="number quarter-total">${formatCurrency(communityBasedTotals.plannedQ3)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedOct)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedNov)}</td>
        <td class="number">${formatCurrency(communityBasedTotals.plannedDec)}</td>
        <td class="number quarter-total">${formatCurrency(communityBasedTotals.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(communityBasedTotals.plannedTotal)}</td>
      </tr>

      <tr class="grand-total">
        <td style="text-align: right; padding-right: 10px;">GRAND TOTAL</td>
        <td class="number">${formatCurrency(item.totalAllotment)}</td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number quarter-total">${formatCurrency(item.grandTotals.plannedQ1)}</td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number quarter-total">${formatCurrency(item.grandTotals.plannedQ2)}</td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number quarter-total">${formatCurrency(item.grandTotals.plannedQ3)}</td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number"></td>
        <td class="number quarter-total">${formatCurrency(item.grandTotals.plannedQ4)}</td>
        <td class="number row-total">${formatCurrency(item.grandTotals.plannedTotal)}</td>
      </tr>
    </tbody>
  </table>

  <div class="signatures-container">
    <div class="signature-box">
      <div class="signature-title">Prepared by:</div>
      <div class="signature-line-container">
        <div class="signature-name">${escapeHtml(signatories.preparedByName) || "&nbsp;"}</div>
        <div class="signature-role">${escapeHtml(signatories.preparedByDesignation)}</div>
      </div>
    </div>
    <div class="signature-box">
      <div class="signature-title">Approved by:</div>
      <div class="signature-line-container">
        <div class="signature-name">${escapeHtml(signatories.approvedByName) || "&nbsp;"}</div>
        <div class="signature-role">${escapeHtml(signatories.approvedByDesignation)}</div>
      </div>
    </div>
  </div>
</body>
</html>
`;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "ID required" }, { status: 400 });
  }

  const item = await getFundUtilizationDetailExportData(id);

  if (!item) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Check province access
  const scopedProvince = getScopedProvince(session.user as any);
  if (scopedProvince && item.province !== scopedProvince) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const signatoryConfig = await getSystemSettingValue(
      CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
    );
    const signatoriesByProvince = parseCashProgramSignatoryMap(signatoryConfig);
    const signatories = resolveCashProgramSignatories(
      signatoriesByProvince,
      item.province,
      {
        preparedByName: item.preparedByName || "",
        approvedByName: item.approvedByName || "",
      },
    );
    const pdfBuffer = await dbCache.get(
      `fundUtilization:export:detailPdf:v8:${id}:${JSON.stringify(signatories)}`,
      async () => {
        const html = generateHTMLReport(item, signatories);
        const generated = await generatePDF(html, true, false, {
          margin: { top: "15mm", bottom: "15mm", left: "10mm", right: "10mm" },
        });
        return Buffer.from(generated);
      },
      FUND_UTILIZATION_DETAIL_PDF_TTL,
    );

    await logDataExport(
      req,
      session.user as any,
      "fund-utilization-detail-pdf",
      {
        id,
        province: item.province,
        year: item.year,
      },
    );

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      headers: exportHeaders(
        "application/pdf",
        `Cash_Program_${item.province}_${item.year}.pdf`,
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
