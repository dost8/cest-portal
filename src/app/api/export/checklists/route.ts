import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { Permissions } from "@/config/permissions";
import {
  normalizeProjectRequirementEntriesForSections,
  projectTypeCategories,
  resolveProjectTypeCategory,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import { auth } from "@/lib/auth";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import {
  createDefaultGiaRpmoEvaluationForm,
  parseProjectRequirementRemarksEnvelope,
} from "@/lib/gia-rpmo-evaluation-form";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";

const liquidationFields = [
  "afr",
  "terminalReports",
  "par",
  "lep",
  "personnelList",
  "rci",
  "rd",
  "copyOfOr",
  "jev",
  "insuranceWarranty",
  "scheduleAP",
  "reportIncome",
  "certCompletion",
  "form14",
  "acctAfr",
  "acctLep",
] as const;

const donationFields = [
  "letterRequest",
  "endorsement",
  "equipmentList",
  "par",
  "tafr",
  "ptr",
  "itr",
] as const;

const liquidationSelect = {
  afr: true,
  terminalReports: true,
  par: true,
  lep: true,
  personnelList: true,
  rci: true,
  rd: true,
  copyOfOr: true,
  jev: true,
  insuranceWarranty: true,
  scheduleAP: true,
  reportIncome: true,
  certCompletion: true,
  form14: true,
  acctAfr: true,
  acctLep: true,
  status: true,
  remarks: true,
  forDonation: true,
} as const;

const donationSelect = {
  letterRequest: true,
  endorsement: true,
  equipmentList: true,
  par: true,
  tafr: true,
  ptr: true,
  itr: true,
  remarks: true,
} as const;

const provinceNames: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
};

const boolToText = (value: boolean) => (value ? "Yes" : "No");
const statusToBool = (value: string | null | undefined) =>
  value === "SUBMITTED";

function safeRequirementEntries(
  value: string | null | undefined,
  sections: ProjectRequirementSection[],
) {
  if (!value) return {};
  try {
    return normalizeProjectRequirementEntriesForSections(
      JSON.parse(value),
      sections,
    );
  } catch {
    return {};
  }
}

const getProjectType = (row: {
  projectType?: string | null;
  internallyManaged: string | null;
  title: string;
}) => resolveProjectTypeCategory(row);

function getRequirementTotal(row: any, sections: ProjectRequirementSection[]) {
  const type = getProjectType(row);
  const typeIndex = projectTypeCategories.findIndex(
    (category) => category.code === type.code,
  );
  return sections.reduce(
    (sum, section) =>
      sum +
      section.items.filter(
        (item) => typeIndex === -1 || item.appliesTo[typeIndex] === "required",
      ).length,
    0,
  );
}

function getCompletionFilterMatch(
  done: number,
  total: number,
  filter: string | null,
) {
  if (!filter || filter === "all") return true;
  if (filter === "complete") return done === total;
  if (filter === "partial") return done > 0 && done !== total;
  if (filter === "none") return done === 0;
  return true;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const user = session.user as any;
  const forbidden = requireExportPermissions(user, [
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim().toLowerCase() || "";
  const province = searchParams.get("province");
  const year = searchParams.get("year");
  const type = searchParams.get("type");
  const requirements = searchParams.get("requirements");
  const liquidation = searchParams.get("liquidation");
  const donation = searchParams.get("donation");

  const [sections, projects] = await Promise.all([
    getProjectRequirementSections(),
    prisma.project.findMany({
      where: {
        deleted: false,
        ...getProjectVisibilityFilter(user),
      } as any,
      select: {
        id: true,
        cestCode: true,
        title: true,
        year: true,
        province: true,
        implementingAgency: true,
        internallyManaged: true,
        projectType: true,
        dostFunding: true,
        amountLiquidated: true,
        utilizationRate: true,
        extensionRealignment: true,
        projectRequirementChecklist: {
          select: { entries: true, remarks: true },
        },
        liquidationDocChecklist: { select: liquidationSelect },
        donationRegistry: { select: donationSelect },
      },
      orderBy: [{ year: "desc" }, { cestCode: "asc" }],
    }),
  ]);

  const filtered = projects.filter((project) => {
    const projectType = getProjectType(project);
    const rowYear = project.year;
    if (province && province !== "all" && project.province !== province)
      return false;
    if (year && year !== "all" && String(rowYear ?? "") !== year) return false;
    if (type && type !== "all" && projectType.code !== type) return false;

    const entries = safeRequirementEntries(
      project.projectRequirementChecklist?.entries,
      sections,
    );
    const requirementRemarks = parseProjectRequirementRemarksEnvelope(
      project.projectRequirementChecklist?.remarks,
      createDefaultGiaRpmoEvaluationForm(project),
    ).notes;
    const requirementDone = Object.values(entries).filter(Boolean).length;
    const requirementTotal = getRequirementTotal(project, sections);
    const liquidationDone = liquidationFields.filter(
      (field) => project.liquidationDocChecklist?.[field] === true,
    ).length;
    const donationDone = donationFields.filter((field) =>
      statusToBool(project.donationRegistry?.[field]),
    ).length;

    if (
      !getCompletionFilterMatch(requirementDone, requirementTotal, requirements)
    )
      return false;
    if (
      !getCompletionFilterMatch(
        liquidationDone,
        liquidationFields.length,
        liquidation,
      )
    )
      return false;
    if (
      !getCompletionFilterMatch(donationDone, donationFields.length, donation)
    )
      return false;
    if (!search) return true;

    return [
      project.cestCode,
      project.title,
      project.province,
      provinceNames[project.province],
      project.implementingAgency,
      projectType.code,
      projectType.label,
      requirementRemarks,
      project.liquidationDocChecklist?.remarks,
      project.donationRegistry?.remarks,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(search));
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sanitizeSheetName("Checklists"));
  sheet.columns = [
    { header: "Project ID", key: "projectId", width: 28 },
    { header: "CEST Code", key: "cestCode", width: 16 },
    { header: "Project Title", key: "title", width: 42 },
    { header: "Province", key: "province", width: 18 },
    { header: "Year", key: "year", width: 8 },
    { header: "Type", key: "type", width: 16 },
    { header: "DOST Funding", key: "dostFunding", width: 16 },
    { header: "Requirements Score", key: "requirementsScore", width: 18 },
    ...sections.flatMap((section) =>
      section.items.map((item) => ({
        header: `Requirement: ${item.label}`,
        key: `req_${item.id}`,
        width: 18,
      })),
    ),
    { header: "Requirements Remarks", key: "requirementsRemarks", width: 30 },
    { header: "Liquidation Score", key: "liquidationScore", width: 18 },
    ...liquidationFields.map((field) => ({
      header: `Liquidation: ${field}`,
      key: `liq_${field}`,
      width: 14,
    })),
    { header: "Liquidation Status", key: "liquidationStatus", width: 16 },
    { header: "Liquidation Remarks", key: "liquidationRemarks", width: 30 },
    { header: "Donation Score", key: "donationScore", width: 18 },
    ...donationFields.map((field) => ({
      header: `Donation: ${field}`,
      key: `don_${field}`,
      width: 14,
    })),
    { header: "Donation Remarks", key: "donationRemarks", width: 30 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF00A4F0" },
  };
  formatMoneyColumns(sheet, ["dostFunding"]);

  filtered.forEach((project) => {
    const entries = safeRequirementEntries(
      project.projectRequirementChecklist?.entries,
      sections,
    );
    const requirementRemarks = parseProjectRequirementRemarksEnvelope(
      project.projectRequirementChecklist?.remarks,
      createDefaultGiaRpmoEvaluationForm(project),
    ).notes;
    const requirementTotal = getRequirementTotal(project, sections);
    const requirementDone = Object.values(entries).filter(Boolean).length;
    const liquidationDone = liquidationFields.filter(
      (field) => project.liquidationDocChecklist?.[field] === true,
    ).length;
    const donationDone = donationFields.filter((field) =>
      statusToBool(project.donationRegistry?.[field]),
    ).length;
    const row: Record<string, unknown> = {
      projectId: project.id,
      cestCode: project.cestCode,
      title: project.title,
      province: provinceNames[project.province] || project.province,
      year: project.year ?? "",
      type: getProjectType(project).code,
      dostFunding: project.dostFunding ? Number(project.dostFunding) : null,
      requirementsScore: `${requirementDone}/${requirementTotal}`,
      requirementsRemarks: requirementRemarks,
      liquidationScore: `${liquidationDone}/${liquidationFields.length}`,
      liquidationStatus: project.liquidationDocChecklist?.status || "",
      liquidationRemarks: project.liquidationDocChecklist?.remarks || "",
      donationScore: `${donationDone}/${donationFields.length}`,
      donationRemarks: project.donationRegistry?.remarks || "",
    };
    sections.forEach((section) => {
      section.items.forEach((item) => {
        row[`req_${item.id}`] = boolToText(entries[item.id] === true);
      });
    });
    liquidationFields.forEach((field) => {
      row[`liq_${field}`] = boolToText(
        project.liquidationDocChecklist?.[field] === true,
      );
    });
    donationFields.forEach((field) => {
      row[`don_${field}`] = boolToText(
        statusToBool(project.donationRegistry?.[field]),
      );
    });
    sheet.addRow(row);
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await logDataExport(req, user, "checklists-xlsx", {
    rowCount: filtered.length,
    province: province ?? null,
    year: year ?? null,
    type: type ?? null,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `checklists-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
