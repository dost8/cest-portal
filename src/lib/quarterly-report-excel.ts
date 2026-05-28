import ExcelJS from "exceljs";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import type { CestReportPdfData } from "@/lib/cest-report-data";
import { provinceLabels } from "@/lib/types";
import type { FourPsQuarterData } from "@/lib/four-ps-report-data";
import type { EpahpQuarterData } from "@/lib/epahp-report-data";
import type { ElcacYearData } from "@/lib/elcac-data";

export const EXCEL_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const HEADER_FILL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FF00A4F0" },
};
const HEADER_FONT = { bold: true, color: { argb: "FFFFFFFF" } };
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

function createWorkbook() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();
  return workbook;
}

function styleSheet(sheet: ExcelJS.Worksheet) {
  const headerRow = sheet.getRow(1);
  headerRow.font = HEADER_FONT;
  headerRow.fill = HEADER_FILL;
  headerRow.alignment = {
    vertical: "middle",
    horizontal: "center",
    wrapText: true,
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(sheet.columnCount, 1) },
  };
  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.alignment = { vertical: "top", wrapText: true };
    });
  });
}

function addInfoSheet(
  workbook: ExcelJS.Workbook,
  rows: Array<[string, string | number]>,
) {
  const sheet = workbook.addWorksheet(sanitizeSheetName("Export Info"));
  sheet.columns = [
    { header: "Field", key: "field", width: 24 },
    { header: "Value", key: "value", width: 42 },
  ];
  sheet.addRows([
    { field: "Generated", value: new Date().toLocaleString() },
    ...rows.map(([field, value]) => ({ field, value })),
  ]);
  styleSheet(sheet);
}

function getProvinceLabel(province: string) {
  return provinceLabels[province] || province.replace(/_/g, " ");
}

async function toBuffer(workbook: ExcelJS.Workbook) {
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function buildCestQuarterlyExcelBuffer(data: CestReportPdfData) {
  const workbook = createWorkbook();
  addInfoSheet(workbook, [
    ["Report", "CEST Quarterly Report"],
    ["Quarter", `${data.quarter.quarter} ${data.quarter.year}`],
    ["Period", data.quarter.label],
  ]);

  const entryMap = new Map(
    data.quarterEntries.map((entry) => [
      `${entry.kpiId}:${entry.pstoId}`,
      entry,
    ]),
  );
  const sectionASheet = workbook.addWorksheet(sanitizeSheetName("Section A"));
  sectionASheet.columns = [
    { header: "Intervention / KPI", key: "kpi", width: 42 },
    { header: "Total", key: "total", width: 12 },
    ...data.pstos.flatMap((psto) => [
      { header: `${psto.name} Male`, key: `psto_${psto.id}_male`, width: 16 },
      {
        header: `${psto.name} Female`,
        key: `psto_${psto.id}_female`,
        width: 16,
      },
    ]),
  ];
  sectionASheet.addRows(
    data.kpis
      .filter((kpi) => kpi.isSexDisaggregated)
      .map((kpi) => {
        const row: Record<string, string | number> = {
          kpi: `No. of ${kpi.name}`,
          total: 0,
        };
        for (const psto of data.pstos) {
          const entry = entryMap.get(`${kpi.id}:${psto.id}`);
          const male = entry?.male ?? 0;
          const female = entry?.female ?? 0;
          row[`psto_${psto.id}_male`] = male;
          row[`psto_${psto.id}_female`] = female;
          row.total = Number(row.total) + male + female;
        }
        return row;
      }),
  );
  styleSheet(sectionASheet);

  const sectionBSheet = workbook.addWorksheet(sanitizeSheetName("Section B"));
  sectionBSheet.columns = [
    { header: "KPI", key: "kpi", width: 42 },
    { header: "Total", key: "total", width: 12 },
    ...data.pstos.map((psto) => ({
      header: psto.name,
      key: `psto_${psto.id}`,
      width: 16,
    })),
  ];
  sectionBSheet.addRows(
    data.kpis
      .filter((kpi) => !kpi.isSexDisaggregated)
      .map((kpi) => {
        const row: Record<string, string | number> = {
          kpi: kpi.name,
          total: 0,
        };
        for (const psto of data.pstos) {
          const value = entryMap.get(`${kpi.id}:${psto.id}`)?.value ?? 0;
          row[`psto_${psto.id}`] = value;
          row.total = Number(row.total) + value;
        }
        return row;
      }),
  );
  styleSheet(sectionBSheet);

  const jobsSheet = workbook.addWorksheet(sanitizeSheetName("Jobs Generated"));
  jobsSheet.columns = [
    { header: "Province", key: "province", width: 18 },
    { header: "Project Title", key: "projectTitle", width: 45 },
    { header: "Q1 Male", key: "q1Male", width: 12 },
    { header: "Q1 Female", key: "q1Female", width: 12 },
    { header: "Q2 Male", key: "q2Male", width: 12 },
    { header: "Q2 Female", key: "q2Female", width: 12 },
    { header: "Q3 Male", key: "q3Male", width: 12 },
    { header: "Q3 Female", key: "q3Female", width: 12 },
    { header: "Q4 Male", key: "q4Male", width: 12 },
    { header: "Q4 Female", key: "q4Female", width: 12 },
  ];
  const jobsGroups = Array.from(
    data.jobsGenerated.reduce((groups, row) => {
      const province = row.province || "BILIRAN";
      const rows = groups.get(province) ?? [];
      rows.push(row);
      groups.set(province, rows);
      return groups;
    }, new Map<string, typeof data.jobsGenerated>()),
  );
  const emptyJobsTotals = {
    q1Male: 0,
    q1Female: 0,
    q2Male: 0,
    q2Female: 0,
    q3Male: 0,
    q3Female: 0,
    q4Male: 0,
    q4Female: 0,
  };
  const sumJobsRows = (rows: typeof data.jobsGenerated) =>
    rows.reduce(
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
      { ...emptyJobsTotals },
    );
  const jobsRows = jobsGroups.flatMap(([province, rows]) => {
    const subtotal = sumJobsRows(rows);

    return [
      ...rows.map((row) => ({
        ...row,
        province: getProvinceLabel(row.province || province),
      })),
      {
        province: getProvinceLabel(province),
        projectTitle: "Province Total",
        ...subtotal,
      },
    ];
  });
  if (data.jobsGenerated.length > 0) {
    jobsRows.push({
      province: "",
      projectTitle: "Grand Total",
      ...sumJobsRows(data.jobsGenerated),
    });
  }
  jobsSheet.addRows(jobsRows);
  styleSheet(jobsSheet);

  return toBuffer(workbook);
}

export async function buildFourPsQuarterlyExcelBuffer(data: FourPsQuarterData) {
  const workbook = createWorkbook();
  addInfoSheet(workbook, [
    ["Report", "4Ps Quarterly Report"],
    ["Quarter", `${data.quarter} ${data.year}`],
    ["Period", data.label],
  ]);

  const entriesSheet = workbook.addWorksheet(sanitizeSheetName("Entries"));
  entriesSheet.columns = [
    { header: "Agency", key: "agency", width: 24 },
    { header: "Program", key: "program", width: 28 },
    { header: "Type of Intervention", key: "interventionType", width: 28 },
    { header: "Location", key: "location", width: 28 },
    { header: "Date Conducted", key: "dateConducted", width: 18 },
    { header: "Beneficiaries Served", key: "beneficiariesServed", width: 20 },
    {
      header: "Graduating/Exited Served",
      key: "graduatingExitedServed",
      width: 24,
    },
  ];
  entriesSheet.addRows(data.entries);
  styleSheet(entriesSheet);

  const engagementsSheet = workbook.addWorksheet(
    sanitizeSheetName("Engagements"),
  );
  engagementsSheet.columns = [
    { header: "Activity Name", key: "activityName", width: 34 },
    {
      header: "Objective / Date / Venue",
      key: "objectiveDateVenue",
      width: 36,
    },
    { header: "Issues / Concerns", key: "issuesConcerns", width: 36 },
    { header: "Actions Taken", key: "actionsTaken", width: 36 },
  ];
  engagementsSheet.addRows(data.engagements);
  styleSheet(engagementsSheet);

  return toBuffer(workbook);
}

export async function buildEpahpQuarterlyExcelBuffer(data: EpahpQuarterData) {
  const workbook = createWorkbook();
  addInfoSheet(workbook, [
    ["Report", "EPAHP Quarterly Report"],
    ["Quarter", `${data.quarter} ${data.year}`],
    ["Period", data.label],
  ]);

  const programsSheet = workbook.addWorksheet(sanitizeSheetName("Programs"));
  programsSheet.columns = [
    {
      header: "Demand Cluster / Program",
      key: "demandClusterProgram",
      width: 42,
    },
    { header: "Target Description", key: "targetDescription", width: 46 },
    { header: "CBO Entries", key: "cboCount", width: 14 },
  ];
  programsSheet.addRows(
    data.programs.map((program) => ({
      demandClusterProgram: program.demandClusterProgram,
      targetDescription: program.targetDescription,
      cboCount: program.cbos.length,
    })),
  );
  styleSheet(programsSheet);

  const cbosSheet = workbook.addWorksheet(sanitizeSheetName("CBO Entries"));
  cbosSheet.columns = [
    { header: "Demand Cluster / Program", key: "program", width: 36 },
    { header: "Target Description", key: "target", width: 40 },
    { header: "CBO No.", key: "cboNumber", width: 10 },
    { header: "CBO Name", key: "cboName", width: 28 },
    { header: "Members", key: "members", width: 12 },
    { header: "Area / Address", key: "areaAddress", width: 32 },
    { header: "Training Title", key: "trainingTitle", width: 32 },
    { header: "Amount", key: "amount", width: 14 },
    { header: "Status", key: "status", width: 22 },
    { header: "Challenge", key: "challenge", width: 32 },
    { header: "Ways Forward", key: "waysForward", width: 32 },
  ];
  cbosSheet.addRows(
    data.programs.flatMap((program) =>
      program.cbos.map((cbo) => ({
        program: program.demandClusterProgram,
        target: program.targetDescription,
        ...cbo,
      })),
    ),
  );
  formatMoneyColumns(cbosSheet, ["amount"]);
  styleSheet(cbosSheet);

  return toBuffer(workbook);
}

export async function buildElcacQuarterlyExcelBuffer(
  data: ElcacYearData,
  reportOptions: { lgeMonths: number[]; prlecMonths: number[] },
) {
  const workbook = createWorkbook();
  addInfoSheet(workbook, [
    ["Report", "ELCAC Quarterly Report"],
    ["Year", data.year],
  ]);

  const projectMap = new Map(
    data.projects.map((project) => [project.id, project.papName]),
  );
  const lgeSheet = workbook.addWorksheet(sanitizeSheetName("LGE"));
  lgeSheet.columns = [
    { header: "Project Name", key: "projectName", width: 42 },
    ...reportOptions.lgeMonths.flatMap((month) => [
      {
        header: `${MONTH_FULL[month]} Activities`,
        key: `month_${month}_activities`,
        width: 18,
      },
      {
        header: `${MONTH_FULL[month]} Attendees`,
        key: `month_${month}_attendees`,
        width: 18,
      },
    ]),
    { header: "Remarks", key: "remarks", width: 32 },
    { header: "Issues / Concerns", key: "issuesConcerns", width: 32 },
    { header: "Narrative", key: "narrative", width: 36 },
  ];
  lgeSheet.addRows(
    data.lge.map((row) => {
      const item: Record<string, string | number> = {
        projectName: projectMap.get(row.projectId) ?? "",
        remarks: row.remarks,
        issuesConcerns: row.issuesConcerns,
        narrative: row.narrative,
      };
      for (const month of reportOptions.lgeMonths) {
        const monthly = row.monthlyData[String(month)] ?? {
          activities: 0,
          attendees: 0,
        };
        item[`month_${month}_activities`] = monthly.activities;
        item[`month_${month}_attendees`] = monthly.attendees;
      }
      return item;
    }),
  );
  styleSheet(lgeSheet);

  const prlecSheet = workbook.addWorksheet(sanitizeSheetName("PRLEC"));
  prlecSheet.columns = [
    { header: "Project Name", key: "projectName", width: 42 },
    ...reportOptions.prlecMonths.map((month) => ({
      header: MONTH_FULL[month],
      key: `month_${month}`,
      width: 16,
    })),
    { header: "Total", key: "total", width: 12 },
  ];
  prlecSheet.addRows(
    data.prlec.map((row) => {
      const item: Record<string, string | number> = {
        projectName: projectMap.get(row.projectId) ?? "",
        total: row.total,
      };
      for (const month of reportOptions.prlecMonths) {
        item[`month_${month}`] = row.monthlyBeneficiaries[String(month)] ?? 0;
      }
      return item;
    }),
  );
  styleSheet(prlecSheet);

  return toBuffer(workbook);
}
