import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generatePDF } from "@/lib/pdf";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import { provinceLabels } from "@/lib/types";
import {
  getCestReportPdfData,
  type CestQuarterEntry,
  type CestJobsGeneratedRow,
} from "@/lib/cest-report-data";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const CEST_REPORT_PDF_TTL = 5 * 60 * 1000;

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

  const data = await getCestReportPdfData({
    id: quarter.id,
    quarter: quarter.quarter,
    year: quarter.year,
    label: quarter.label,
  });

  const pdf = await dbCache.get(
    `qr:cest:pdf:v4:${quarter.id}`,
    async () => {
      const html = buildCestHtml(
        data.quarter,
        data.quarterEntries,
        data.pstos,
        data.kpis,
        data.yearSummaryEntries,
        data.yearQuarters,
        data.jobsGenerated,
      );
      return generatePDF(html, false, true);
    },
    CEST_REPORT_PDF_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_CEST_PDF_EXPORT",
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
      `CEST-Report-${quarter.quarter}-${quarter.year}.pdf`,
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

function getProvinceLabel(province: string) {
  return provinceLabels[province] || province.replace(/_/g, " ");
}

function getJobsTotals(rows: CestJobsGeneratedRow[]) {
  return rows.reduce(
    (totals, row) => ({
      q1Male: totals.q1Male + row.q1Male,
      q1Female: totals.q1Female + row.q1Female,
      q2Male: totals.q2Male + row.q2Male,
      q2Female: totals.q2Female + row.q2Female,
      q3Male: totals.q3Male + row.q3Male,
      q3Female: totals.q3Female + row.q3Female,
      q4Male: totals.q4Male + row.q4Male,
      q4Female: totals.q4Female + row.q4Female,
    }),
    {
      q1Male: 0,
      q1Female: 0,
      q2Male: 0,
      q2Female: 0,
      q3Male: 0,
      q3Female: 0,
      q4Male: 0,
      q4Female: 0,
    },
  );
}

function buildCestHtml(
  quarter: { id: number; quarter: string; year: number; label: string },
  entries: CestQuarterEntry[],
  pstos: Array<{ id: number; name: string }>,
  kpis: Array<{
    id: number;
    name: string;
    isSexDisaggregated: boolean;
    isIntervention: boolean;
  }>,
  yearSummaryEntries: Array<{
    quarterId: number;
    kpiId: number;
    total: number;
  }>,
  yearQuarters: Array<{ id: number; quarter: string; label: string }>,
  jobsGenerated: CestJobsGeneratedRow[],
) {
  const entryMap = new Map<string, CestQuarterEntry>();
  entries.forEach((entry) =>
    entryMap.set(`${entry.kpiId}-${entry.pstoId}`, entry),
  );

  const sectionAKpis = kpis.filter((kpi) => kpi.isSexDisaggregated);
  const sectionBKpis = kpis.filter((kpi) => !kpi.isSexDisaggregated);

  const sectionARows = sectionAKpis
    .map((kpi) => {
      let total = 0;
      const cells = pstos
        .map((psto) => {
          const entry = entryMap.get(`${kpi.id}-${psto.id}`);
          const male = entry?.male ?? 0;
          const female = entry?.female ?? 0;
          total += male + female;
          return `<td class="c">${male}</td><td class="c">${female}</td>`;
        })
        .join("");
      return `<tr><td class="kpi-name">No. of ${escapeHtml(kpi.name)}</td><td class="c bold">${total}</td>${cells}</tr>`;
    })
    .join("");

  const sectionAHeaders = pstos
    .map(
      (psto) =>
        `<th colspan="2" class="psto-header">${escapeHtml(psto.name)}<br/><span class="sub">Community Leader/s</span></th>`,
    )
    .join("");

  const sectionASubHeaders = pstos
    .map(() => `<th class="sub-col">Male</th><th class="sub-col">Female</th>`)
    .join("");

  const sectionBRows = sectionBKpis
    .map((kpi) => {
      let total = 0;
      const cells = pstos
        .map((psto) => {
          const entry = entryMap.get(`${kpi.id}-${psto.id}`);
          const val = entry?.value ?? 0;
          total += val;
          return `<td class="c">${val === 0 ? "-" : val}</td>`;
        })
        .join("");
      return `<tr><td class="kpi-name">${escapeHtml(kpi.name)}</td><td class="c bold">${total === 0 ? "-" : total}</td>${cells}</tr>`;
    })
    .join("");

  const sectionBHeaders = pstos
    .map((psto) => `<th class="psto-header-b">${escapeHtml(psto.name)}</th>`)
    .join("");

  const yearSummaryMap = new Map<string, number>();
  yearSummaryEntries.forEach((entry) => {
    yearSummaryMap.set(`${entry.quarterId}-${entry.kpiId}`, entry.total);
  });

  const qColumns = yearQuarters.map((q) => ({
    key: q.id,
    label: q.quarter === "Q4_Dec" ? "Q4 Dec" : q.quarter,
  }));
  const interventionKpis = kpis.filter((kpi) => kpi.isIntervention);

  const summaryRows = kpis
    .map((kpi) => {
      let yearTotal = 0;
      const qCells = qColumns
        .map((q) => {
          const val = yearSummaryMap.get(`${q.key}-${kpi.id}`) ?? 0;
          yearTotal += val;
          return `<td class="c">${val === 0 ? "-" : val}</td>`;
        })
        .join("");
      return `<tr><td class="kpi-name">${kpi.isSexDisaggregated ? "No. of " : ""}${escapeHtml(kpi.name)}</td>${qCells}<td class="c bold">${yearTotal === 0 ? "-" : yearTotal}</td></tr>`;
    })
    .join("");

  let subtotalRow = "";
  {
    let yearTotal = 0;
    const qCells = qColumns
      .map((q) => {
        let qTotal = 0;
        interventionKpis.forEach((kpi) => {
          qTotal += yearSummaryMap.get(`${q.key}-${kpi.id}`) ?? 0;
        });
        yearTotal += qTotal;
        return `<td class="c bold">${qTotal === 0 ? "-" : qTotal}</td>`;
      })
      .join("");
    subtotalRow = `<tr class="subtotal"><td class="kpi-name bold">Subtotal (Interventions: review/trainings, scholarship, technology training, packaging/labeling)</td>${qCells}<td class="c bold">${yearTotal === 0 ? "-" : yearTotal}</td></tr>`;
  }

  const jobsTotals = getJobsTotals(jobsGenerated);
  const jobsProvinceGroups = Array.from(
    jobsGenerated.reduce((groups, row) => {
      const province = row.province || "BILIRAN";
      const rows = groups.get(province) ?? [];
      rows.push(row);
      groups.set(province, rows);
      return groups;
    }, new Map<string, CestJobsGeneratedRow[]>()),
  ).map(([province, rows]) => ({
    province,
    rows,
    totals: getJobsTotals(rows),
  }));

  const jobsRows = jobsGenerated.length
    ? jobsProvinceGroups
        .map((group, groupIndex) => {
          const projectRows = group.rows
            .map(
              (row, rowIndex) => `<tr>
            <td class="c">${rowIndex + 1}</td>
            <td class="c">${escapeHtml(getProvinceLabel(row.province || group.province))}</td>
            <td class="project-title">${escapeHtml(row.projectTitle)}</td>
            <td class="c">${row.q1Male || ""}</td>
            <td class="c">${row.q1Female || ""}</td>
            <td class="c">${row.q2Male || ""}</td>
            <td class="c">${row.q2Female || ""}</td>
            <td class="c">${row.q3Male || ""}</td>
            <td class="c">${row.q3Female || ""}</td>
            <td class="c">${row.q4Male || ""}</td>
            <td class="c">${row.q4Female || ""}</td>
          </tr>`,
            )
            .join("");

          const subtotalRow = `<tr class="province-total">
            <td colspan="3" class="total-label">${escapeHtml(getProvinceLabel(group.province))} Total</td>
            <td class="c">${group.totals.q1Male || ""}</td>
            <td class="c">${group.totals.q1Female || ""}</td>
            <td class="c">${group.totals.q2Male || ""}</td>
            <td class="c">${group.totals.q2Female || ""}</td>
            <td class="c">${group.totals.q3Male || ""}</td>
            <td class="c">${group.totals.q3Female || ""}</td>
            <td class="c">${group.totals.q4Male || ""}</td>
            <td class="c">${group.totals.q4Female || ""}</td>
          </tr>`;

          return `${projectRows}${subtotalRow}`;
        })
        .join("")
    : `<tr><td class="c" colspan="11">No jobs generated entries recorded for CY ${escapeHtml(quarter.year)}.</td></tr>`;

  const jobsTotalRow = `<tr class="total-row">
    <td colspan="3" class="total-label">GRAND TOTAL</td>
    <td class="c">${jobsTotals.q1Male || ""}</td>
    <td class="c">${jobsTotals.q1Female || ""}</td>
    <td class="c">${jobsTotals.q2Male || ""}</td>
    <td class="c">${jobsTotals.q2Female || ""}</td>
    <td class="c">${jobsTotals.q3Male || ""}</td>
    <td class="c">${jobsTotals.q3Female || ""}</td>
    <td class="c">${jobsTotals.q4Male || ""}</td>
    <td class="c">${jobsTotals.q4Female || ""}</td>
  </tr>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>CEST Accomplishment Report</title>
<style>
  @page { size: A4 portrait; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10px; margin: 0; padding: 4px 0 0 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h2 { color: #000; margin: 0 0 4px 0; font-size: 13px; font-weight: bold; text-align: center; }
  h3 { color: #000; margin: 10px 0 5px 0; font-size: 11px; font-weight: bold; }
  .subtitle { color: #000; font-size: 10px; margin: 0 0 8px 0; text-align: center; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 8px; table-layout: fixed; word-wrap: break-word; overflow-wrap: break-word; }
  th { background: #fff; color: #000; font-weight: bold; text-align: center; padding: 4px 3px; font-size: 8px; border: 1px solid #000; word-wrap: break-word; overflow-wrap: break-word; }
  td { border: 1px solid #000; padding: 3px 4px; font-size: 9px; word-wrap: break-word; overflow-wrap: break-word; }
  .psto-header { font-size: 8px; }
  .psto-header-b { font-size: 8px; }
  .sub { font-weight: normal; font-size: 7px; color: #000; }
  .sub-col { font-size: 7px; font-weight: bold; background: #fff; color: #000; border: 1px solid #000; }
  .kpi-name { text-align: left; padding-left: 4px; font-size: 8px; white-space: normal; word-wrap: break-word; }
  .c { text-align: center; }
  .bold { font-weight: bold; }
  .note { font-size: 9px; color: #000; font-style: italic; margin-top: 4px; }
  .page-break { page-break-before: always; }
  .subtotal td { background: #fff; border-top: 2px solid #000; font-weight: bold; }
  .jobs-table { table-layout: fixed; }
  .jobs-table th { font-size: 9px; padding: 3px 2px; }
  .jobs-table td { font-size: 8px; padding: 3px 3px; }
  .project-title { text-align: left; white-space: normal; word-wrap: break-word; overflow-wrap: break-word; }
  .province-total td { border-top: 2px solid #000; font-weight: bold; background: #f5f5f5; }
  .total-row td { border-top: 2px solid #000; font-weight: bold; font-size: 11px; }
  .total-label { text-align: right; font-size: 14px !important; }
  @media print {
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>

<h2>CEST Accomplishment Report</h2>
<p class="subtitle">${escapeHtml(quarter.label)}</p>

<h3>Section A: Beneficiaries & Employment (Sex-Disaggregated)</h3>
<table>
  <thead>
    <tr>
      <th rowspan="2" style="min-width:160px;text-align:left;">Interventions (KPI)</th>
      <th rowspan="2" style="width:45px;">Total</th>
      ${sectionAHeaders}
    </tr>
    <tr>
      ${sectionASubHeaders}
    </tr>
  </thead>
  <tbody>
    ${sectionARows}
  </tbody>
</table>
<p class="note">Note: The group/community leader will be used as a reference for the sex disaggregation.</p>

<h3>Section B: KPI Accomplishments</h3>
<table>
  <thead>
    <tr>
      <th style="min-width:220px;text-align:left;">KPIs</th>
      <th style="width:45px;">Total</th>
      ${sectionBHeaders}
    </tr>
  </thead>
  <tbody>
    ${sectionBRows}
  </tbody>
</table>

<div class="page-break"></div>

<h2>CEST Accomplishment Summary &mdash; CY ${quarter.year}</h2>
<p class="subtitle">Annual Summary across all quarters</p>

<table>
  <thead>
    <tr>
      <th style="min-width:280px;text-align:left;">Key Performance Indicators</th>
      ${qColumns.map((q) => `<th style="width:60px;">${escapeHtml(q.label)}</th>`).join("")}
      <th style="width:60px;">Total</th>
    </tr>
  </thead>
  <tbody>
    ${summaryRows}
    ${subtotalRow}
  </tbody>
</table>

<div class="page-break"></div>

<h2>No. of Jobs Generated for CY ${quarter.year}</h2>
<table class="jobs-table">
  <thead>
    <tr>
      <th rowspan="3" style="width:32px;">No.</th>
      <th rowspan="3" style="width:72px;font-size:10px;">Province</th>
      <th rowspan="3" style="width:42%;font-size:10px;">Project Title</th>
      <th colspan="8" style="font-size:11px;">No. of Jobs Generated for CY ${quarter.year}</th>
    </tr>
    <tr>
      <th colspan="2">Q1</th>
      <th colspan="2">Q2</th>
      <th colspan="2">Q3</th>
      <th colspan="2">Q4</th>
    </tr>
    <tr>
      <th>M</th><th>F</th>
      <th>M</th><th>F</th>
      <th>M</th><th>F</th>
      <th>M</th><th>F</th>
    </tr>
  </thead>
  <tbody>
    ${jobsRows}
    ${jobsGenerated.length ? jobsTotalRow : ""}
  </tbody>
</table>

</body>
</html>`;
}
