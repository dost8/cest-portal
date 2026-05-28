import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generatePDF } from "@/lib/pdf";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import {
  getFourPsQuarterData,
  type FourPsEngagementData,
  type FourPsEntryData,
} from "@/lib/four-ps-report-data";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const FOUR_PS_REPORT_PDF_TTL = 5 * 60 * 1000;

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

  const data = await getFourPsQuarterData({
    id: quarter.id,
    quarter: quarter.quarter,
    year: quarter.year,
    label: quarter.label,
  });

  const pdf = await dbCache.get(
    `qr:fourPs:pdf:v3:${quarter.id}`,
    async () => {
      const html = buildFourPsHtml(data, data.entries, data.engagements);
      return generatePDF(html, false, true);
    },
    FOUR_PS_REPORT_PDF_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_PDF_EXPORT",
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
      `4Ps-Report-${quarter.quarter}-${quarter.year}.pdf`,
    ),
  });
}

function getQuarterPeriod(label: string): string {
  const match = label.match(/^(\w+)\s*-\s*(\w+)\s+(\d+)$/);
  if (match) return `${match[1]}-${match[2]} ${match[3]}`;
  return label;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildFourPsHtml(
  quarter: { quarter: string; year: number; label: string },
  entries: FourPsEntryData[],
  engagements: FourPsEngagementData[],
) {
  const period = escapeHtml(getQuarterPeriod(quarter.label));

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>4Ps Accomplishment Report</title>
<style>
  @page { size: A4 portrait; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; margin: 0; padding: 4px 0 0 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h2 { color: #000; margin: 0 0 4px 0; font-size: 14px; font-weight: bold; text-align: center; }
  h3 { color: #000; margin: 10px 0 5px 0; font-size: 12px; font-weight: bold; }
  .subtitle { color: #000; font-size: 11px; margin: 0 0 8px 0; text-align: center; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 8px; table-layout: fixed; word-wrap: break-word; overflow-wrap: break-word; }
  th { background: #fff; color: #000; font-weight: bold; text-align: center; padding: 4px 3px; font-size: 10px; border: 1px solid #000; word-wrap: break-word; overflow-wrap: break-word; }
  td { border: 1px solid #000; padding: 3px 4px; font-size: 10px; word-wrap: break-word; overflow-wrap: break-word; }
  .c { text-align: center; }
  .bold { font-weight: bold; }
  .page-break { page-break-before: always; }
  @media print {
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>

<h2>4Ps Accomplishment Report</h2>
<p class="subtitle">${period}</p>

<h3>Regional Updates and Accomplishments</h3>
<table>
  <thead>
    <tr>
      <th style="width:14%;">Name of Agency/<br/>CSO</th>
      <th style="width:12%;">Name of Programs<br/>and Services</th>
      <th style="width:26%;">Type of Intervention<br/>(livelihood, employment, trainings, etc.)</th>
      <th style="width:14%;">City/Municipalities/<br/>Provinces Covered</th>
      <th style="width:12%;">Period/<br/>Dates Conducted</th>
      <th style="width:11%;">No. of 4Ps<br/>Beneficiaries/<br/>Households Served</th>
      <th style="width:11%;">No. of 4Ps<br/>Graduating/<br/>Exited HH Served</th>
    </tr>
  </thead>
  <tbody>
    ${
      entries.length === 0
        ? '<tr><td class="c" colspan="7" style="height:60px;color:#000;">No entries for this quarter.</td></tr>'
        : entries
            .map(
              (e) =>
                `<tr>
          <td>${escapeHtml(e.agency)}</td>
          <td>${escapeHtml(e.program)}</td>
          <td>${escapeHtml(e.interventionType)}</td>
          <td>${escapeHtml(e.location)}</td>
          <td class="c">${escapeHtml(e.dateConducted)}</td>
          <td class="c">${escapeHtml(e.beneficiariesServed)}</td>
          <td class="c">${escapeHtml(e.graduatingExitedServed != null && e.graduatingExitedServed !== 0 ? e.graduatingExitedServed : "-")}</td>
        </tr>`,
            )
            .join("")
    }
  </tbody>
</table>

<div class="page-break"></div>

<h3>Regional Engagements and Partnership Activities</h3>
<table>
  <thead>
    <tr>
      <th style="width:30%;">Name of Engagements and Activities</th>
      <th style="width:25%;">Objective, Date, Venue</th>
      <th style="width:22%;">Issues and Concerns</th>
      <th style="width:23%;">Actions Taken</th>
    </tr>
  </thead>
  <tbody>
    ${
      engagements.length === 0
        ? '<tr><td class="c" colspan="4" style="height:60px;color:#000;">No engagements for this quarter.</td></tr>'
        : engagements
            .map(
              (e) =>
                `<tr>
          <td>${escapeHtml(e.activityName || "-")}</td>
          <td>${escapeHtml(e.objectiveDateVenue || "-")}</td>
          <td>${escapeHtml(e.issuesConcerns || "-")}</td>
          <td>${escapeHtml(e.actionsTaken || "-")}</td>
        </tr>`,
            )
            .join("")
    }
  </tbody>
</table>

</body>
</html>`;
}
