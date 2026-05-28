import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generatePDF } from "@/lib/pdf";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import {
  getElcacYearData,
  type ElcacLgeRow,
  type ElcacProjectSummary,
  type ElcacPrlecRow,
} from "@/lib/elcac-data";
import {
  getElcacReportOptions,
  type ElcacReportOptions,
} from "@/lib/quarterly-report-config";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const ELCAC_REPORT_PDF_TTL = 5 * 60 * 1000;
const MONTH_FULL = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_SHORT = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const yearParam = req.nextUrl.searchParams.get("year");
  const quarterIdParam = normalizeNumericId(
    req.nextUrl.searchParams.get("quarterId"),
  );

  let yr: number | null;

  if (yearParam) {
    yr = normalizeReportYear(yearParam);
  } else if (quarterIdParam) {
    const quarter = await prisma.reportQuarter.findUnique({
      where: { id: quarterIdParam },
    });
    if (!quarter) {
      return noStoreJson({ error: "Quarter not found" }, { status: 404 });
    }
    yr = quarter.year;
  } else {
    return noStoreJson(
      { error: "year or quarterId is required" },
      { status: 400 },
    );
  }

  if (!yr) {
    return noStoreJson(
      { error: "year must be a valid integer" },
      { status: 400 },
    );
  }

  const [data, reportOptions] = await Promise.all([
    getElcacYearData(yr),
    getElcacReportOptions(),
  ]);
  const pdf = await dbCache.get(
    `qr:elcac:pdf:v3:${yr}`,
    async () => {
      const html = buildElcacHtml(
        yr,
        data.projects,
        data.lge,
        data.prlec,
        reportOptions,
      );
      return generatePDF(html, true, true);
    },
    ELCAC_REPORT_PDF_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_PDF_EXPORT",
    "quarterly-report",
    null,
    {
      year: yr,
    },
  );

  return new NextResponse(new Uint8Array(pdf), {
    headers: exportHeaders("application/pdf", `ELCAC-Report-${yr}.pdf`),
  });
}

function buildElcacHtml(
  year: number,
  projects: ElcacProjectSummary[],
  lgeEntries: ElcacLgeRow[],
  prlecEntries: ElcacPrlecRow[],
  reportOptions: ElcacReportOptions,
) {
  const lgeByProject = new Map(
    lgeEntries.map((entry) => [entry.projectId, entry]),
  );
  const prlecByProject = new Map(
    prlecEntries.map((entry) => [entry.projectId, entry]),
  );

  const lgeMonthHeaders = reportOptions.lgeMonths
    .map((m) => `<th colspan="2" class="month-h">${MONTH_FULL[m]}</th>`)
    .join("");

  const lgeSubHeaders = reportOptions.lgeMonths
    .map(
      () =>
        `<th class="sub-h">No. of<br/>Activities</th><th class="sub-h">No. of<br/>Attendees</th>`,
    )
    .join("");

  const lgeRows = projects
    .map((proj) => {
      const projectLge = lgeByProject.get(proj.id);
      const cells = reportOptions.lgeMonths
        .map((m) => {
          const monthData = projectLge?.monthlyData[String(m)];
          const act = monthData?.activities ?? 0;
          const att = monthData?.attendees ?? 0;
          return `<td class="c">${act}</td><td class="c">${att}</td>`;
        })
        .join("");
      return `<tr>
        <td class="proj-name">${escapeHtml(proj.papName)}</td>
        ${cells}
        <td class="txt">${escapeHtml(projectLge?.remarks ?? "")}</td>
        <td class="txt">${escapeHtml(projectLge?.issuesConcerns ?? "")}</td>
        <td class="txt">${escapeHtml(projectLge?.narrative ?? "")}</td>
      </tr>`;
    })
    .join("");

  const prlecMonthHeaders = reportOptions.prlecMonths
    .map((m) => `<th class="month-h-sm">${MONTH_SHORT[m]}</th>`)
    .join("");

  const prlecRows = projects
    .map((proj) => {
      const projectPrlec = prlecByProject.get(proj.id);
      const cells = reportOptions.prlecMonths
        .map((m) => {
          const val = projectPrlec?.monthlyBeneficiaries[String(m)] ?? 0;
          return `<td class="c">${val}</td>`;
        })
        .join("");
      return `<tr>
        <td class="proj-name">${escapeHtml(proj.papName)}</td>
        ${cells}
        <td class="c bold">${reportOptions.prlecMonths.reduce((sum, month) => sum + (projectPrlec?.monthlyBeneficiaries[String(month)] ?? 0), 0)}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>ELCAC Report - ${year}</title>
<style>
  @page { size: A4 landscape; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9px; margin: 0; padding: 4px 0 0 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h2 { color: #000; margin: 0 0 4px 0; font-size: 12px; font-weight: bold; text-align: center; }
  h3 { color: #000; margin: 8px 0 4px 0; font-size: 10px; font-weight: bold; }
  .subtitle { color: #000; font-size: 9px; margin: 0 0 6px 0; text-align: center; }

  table { border-collapse: collapse; width: 100%; margin-bottom: 6px; table-layout: fixed; word-wrap: break-word; overflow-wrap: break-word; }
  .lge-table { table-layout: auto; }
  th, td { border: 1px solid #000; padding: 2px 3px; font-size: 7.5px; word-wrap: break-word; overflow-wrap: break-word; }
  th { background: #fff; color: #000; font-weight: bold; text-align: center; vertical-align: middle; }
  .month-h { font-size: 7.5px; }
  .month-h-sm { font-size: 7px; }
  .sub-h { font-size: 6.5px; background: #fff; color: #000; border: 1px solid #000; font-weight: bold; }
  .top-h { font-size: 8px; }
  .proj-name { text-align: left; padding: 2px 3px; word-break: break-word; font-size: 7.5px; vertical-align: top; }
  .c { text-align: center; font-size: 7.5px; }
  .txt { text-align: left; font-size: 7.5px; vertical-align: top; padding: 2px 3px; word-break: break-word; }
  .bold { font-weight: bold; }

  .page-break { page-break-before: always; }

  @media print {
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>

<h2>ELCAC Accomplishment Report</h2>
<p class="subtitle">CY ${year}</p>

<h3>LGE (Local Government Engagement)</h3>

<table class="lge-table">
  <thead>
    <tr>
      <th rowspan="2" class="top-h" style="min-width:220px;">Types of PAPs and<br/>other assistance</th>
      ${lgeMonthHeaders}
      <th rowspan="2" class="top-h" style="min-width:80px;">Remarks</th>
      <th rowspan="2" class="top-h" style="min-width:80px;">Issues &<br/>Concerns</th>
      <th rowspan="2" class="top-h" style="min-width:90px;">Narrative</th>
    </tr>
    <tr>
      ${lgeSubHeaders}
    </tr>
  </thead>
  <tbody>
    ${lgeRows}
  </tbody>
</table>

<div class="page-break"></div>

<h2>No. of Beneficiaries Provided with DOST's Administered Package of Assistance</h2>
<p class="subtitle">CY ${year}</p>

<table>
  <thead>
    <tr>
      <th class="top-h" style="min-width:250px;">Type of PAPs and Other Assistance</th>
      ${prlecMonthHeaders}
      <th class="month-h-sm">Total</th>
    </tr>
  </thead>
  <tbody>
    ${prlecRows}
  </tbody>
</table>

</body>
</html>`;
}
