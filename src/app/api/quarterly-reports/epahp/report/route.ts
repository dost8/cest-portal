import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generatePDF } from "@/lib/pdf";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import {
  getEpahpQuarterData,
  type EpahpProgramData,
} from "@/lib/epahp-report-data";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const EPAHP_REPORT_PDF_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const quarterId = normalizeNumericId(
    req.nextUrl.searchParams.get("quarterId"),
  );
  const quarterParam = normalizeQuarter(
    req.nextUrl.searchParams.get("quarter"),
  );
  const yearParam = normalizeReportYear(req.nextUrl.searchParams.get("year"));

  const quarter = quarterId
    ? await prisma.reportQuarter.findUnique({
        where: { id: quarterId },
      })
    : quarterParam && yearParam
      ? await getOrCreateReportQuarter(yearParam, quarterParam)
      : null;

  if (!quarter) {
    return noStoreJson({ error: "Quarter not found" }, { status: 404 });
  }

  const data = await getEpahpQuarterData({
    id: quarter.id,
    quarter: quarter.quarter,
    year: quarter.year,
    label: quarter.label,
  });

  const pdf = await dbCache.get(
    `qr:epahp:pdf:v3:${quarter.id}`,
    async () => {
      const html = buildEpahpHtml(data, data.programs);
      return generatePDF(html, false, true);
    },
    EPAHP_REPORT_PDF_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_PDF_EXPORT",
    "quarterly-report",
    quarter.id,
    {
      quarter: quarter.quarter,
      year: quarter.year,
    },
  );

  return new NextResponse(new Uint8Array(pdf), {
    headers: exportHeaders(
      "application/pdf",
      `EPAHP-Report-${quarter.quarter}-${quarter.year}.pdf`,
    ),
  });
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildEpahpHtml(
  quarter: { quarter: string; year: number; label: string },
  programs: EpahpProgramData[],
) {
  const MIN_ROWS = 5;

  const programBlocks = programs
    .map((prog) => {
      const cbos = prog.cbos;
      const rowCount = Math.max(cbos.length, MIN_ROWS);

      const cboRows: string[] = [];
      for (let i = 0; i < rowCount; i++) {
        const e = cbos[i];
        cboRows.push(`<tr>
        ${i === 0 ? `<td class="cell prog" rowspan="${rowCount}">${escapeHtml(prog.demandClusterProgram)}</td>` : ""}
        ${i === 0 ? `<td class="cell target" rowspan="${rowCount}">${escapeHtml(prog.targetDescription)}</td>` : ""}
        <td class="cell c">${i + 1}.</td>
        <td class="cell">${escapeHtml(e?.cboName || "")}</td>
        <td class="cell c">${escapeHtml(e ? e.members : "")}</td>
        <td class="cell">${escapeHtml(e?.areaAddress || "")}</td>
        <td class="cell">${escapeHtml(e?.trainingTitle || "")}</td>
        <td class="cell c">${escapeHtml(e?.amount || "")}</td>
        <td class="cell">${escapeHtml(e?.status || "")}</td>
        <td class="cell">${escapeHtml(e?.challenge || "")}</td>
        <td class="cell">${escapeHtml(e?.waysForward || "")}</td>
      </tr>`);
      }
      return cboRows.join("");
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>EPAHP Report - ${escapeHtml(quarter.quarter)} ${escapeHtml(quarter.year)}</title>
<style>
  @page { size: A4 portrait; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10px; margin: 0; padding: 4px 0 0 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h2 { color: #000; margin: 0 0 4px 0; font-size: 13px; font-weight: bold; text-align: center; }
  .subtitle { text-align: center; font-size: 10px; color: #000; margin: 0 0 2px 0; font-style: italic; }
  .quarter-label { text-align: center; font-size: 10px; font-weight: bold; color: #000; margin: 0 0 8px 0; }

  table { border-collapse: collapse; width: 100%; margin-bottom: 8px; table-layout: fixed; word-wrap: break-word; overflow-wrap: break-word; }
  th {
    background: #fff; color: #000; font-weight: bold; text-align: center;
    padding: 4px 3px; border: 1px solid #000; font-size: 9px; vertical-align: middle; word-wrap: break-word; overflow-wrap: break-word;
  }
  .cell { border: 1px solid #000; padding: 3px 4px; font-size: 9px; vertical-align: top; word-wrap: break-word; overflow-wrap: break-word; }
  .c { text-align: center; }
  .prog { font-weight: bold; font-size: 9px; vertical-align: top; }
  .target { font-size: 9px; vertical-align: top; }

  .footer-notes { margin-top: 8px; font-size: 9px; color: #000; font-style: italic; }
  .footer-notes p { margin: 2px 0; }

  @media print {
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>

<h2>EPAHP Accomplishment Report</h2>
<p class="subtitle">${escapeHtml(quarter.label)}</p>

<table>
  <thead>
    <tr>
      <th style="width:14%;">EPAHP RCT Demand Cluster Program<br/>based on JMC No.1 s. 2025</th>
      <th style="width:12%;">Target</th>
      <th style="width:4%;">No. of<br/>CBOs</th>
      <th style="width:10%;">Name of CBOs</th>
      <th style="width:5%;">No. of<br/>Members</th>
      <th style="width:10%;">Area/Place of<br/>Supply/Address<br/>of CBO</th>
      <th style="width:15%;">Title of Skills Training/<br/>Digitalization Focus/<br/>Technical Assistance Focus</th>
      <th style="width:5%;">AMOUNT</th>
      <th style="width:7%;">Status</th>
      <th style="width:9%;">Challenge/Issue/<br/>Concern</th>
      <th style="width:9%;">Ways Forward</th>
    </tr>
  </thead>
  <tbody>
    ${programBlocks}
  </tbody>
</table>

<div class="footer-notes">
  <p>* Kindly place N/A for columns for information that cannot be provided.</p>
  <p>* ALT+ENTER for new row</p>
</div>

</body>
</html>`;
}
