import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  getProjectExportScope,
  parseProjectExportJsonArray,
  PROJECT_EXPORT_PROVINCE_NAMES,
  toProjectExportNumber,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

const IMPACT_ASSESSMENT_EXPORT_FILE_TTL = 5 * 60 * 1000;

function calculateImpactScore(project: {
  noOfIndividualBeneficiaries: unknown;
  noOfGroupBeneficiaries: unknown;
  incomeChangePercent: unknown;
  productionChangePercent: unknown;
  employmentChangePercent: unknown;
  technologyDeployed: unknown;
}) {
  let score = 0;
  const totalBeneficiaries =
    toProjectExportNumber(project.noOfIndividualBeneficiaries) +
    toProjectExportNumber(project.noOfGroupBeneficiaries);

  if (totalBeneficiaries >= 100) score += 30;
  else if (totalBeneficiaries >= 50) score += 20;
  else if (totalBeneficiaries >= 10) score += 10;

  const incomeChange = toProjectExportNumber(project.incomeChangePercent);
  if (incomeChange >= 50) score += 25;
  else if (incomeChange >= 25) score += 15;
  else if (incomeChange >= 10) score += 10;

  const productionChange = toProjectExportNumber(
    project.productionChangePercent,
  );
  if (productionChange >= 50) score += 20;
  else if (productionChange >= 25) score += 15;
  else if (productionChange >= 10) score += 10;

  const employmentChange = toProjectExportNumber(
    project.employmentChangePercent,
  );
  if (employmentChange >= 50) score += 15;
  else if (employmentChange >= 25) score += 10;
  else if (employmentChange >= 10) score += 5;

  const techCount = parseProjectExportJsonArray(
    project.technologyDeployed,
  ).length;
  if (techCount >= 5) score += 10;
  else if (techCount >= 3) score += 7;
  else if (techCount >= 1) score += 5;

  return score;
}

function getImpactLevel(score: number) {
  if (score >= 80) return "High";
  if (score >= 60) return "Medium";
  if (score >= 40) return "Low";
  return "Minimal";
}

function getImpactDescription(
  score: number,
  totalBeneficiaries: number,
  incomeChange: number,
) {
  if (score >= 80) {
    return `High impact with ${totalBeneficiaries} beneficiaries and ${incomeChange}% income increase`;
  }
  if (score >= 60) {
    return `Medium impact reaching ${totalBeneficiaries} beneficiaries with ${incomeChange}% income growth`;
  }
  if (score >= 40) {
    return `Low impact with ${totalBeneficiaries} beneficiaries and ${incomeChange}% income change`;
  }
  return "Minimal impact with limited beneficiary reach and economic outcomes";
}

async function getImpactAssessmentExportData(
  user: {
    id: string;
    role: string;
    province?: string;
    email?: string;
  },
  requestedProvinces?: string[],
  year?: number,
) {
  const scope = getProjectExportScope(user, requestedProvinces, year);

  return dbCache.get(
    `projectExport:impactAssessment:${JSON.stringify({
      visibilityFilter: scope.visibilityFilter,
      requestedProvinces: scope.requestedProvinces,
      year: scope.year,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: scope.where as any,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
        select: {
          cestCode: true,
          title: true,
          province: true,
          year: true,
          municipality: true,
          barangay: true,
          noOfCommunities: true,
          noOfGroupBeneficiaries: true,
          individualBeneficiariesMale: true,
          individualBeneficiariesFemale: true,
          noOfIndividualBeneficiaries: true,
          pwdBeneficiaries: true,
          seniorCitizenBeneficiaries: true,
          farmerBeneficiaries: true,
          fisherfolkBeneficiaries: true,
          personsDeprivedOfLiberty: true,
          noOf4PsBeneficiaries: true,
          incomeBefore: true,
          incomeAfter: true,
          incomeChangePercent: true,
          productionBefore: true,
          productionAfter: true,
          productionChangePercent: true,
          employmentBefore: true,
          employmentAfter: true,
          employmentChangePercent: true,
          accomplishments: true,
          technologyDeployed: true,
          cestEntryPoints: true,
        },
      });

      const rows = projects.map((project) => {
        const totalBeneficiaries =
          toProjectExportNumber(project.noOfIndividualBeneficiaries) +
          toProjectExportNumber(project.noOfGroupBeneficiaries);
        const incomeChange = toProjectExportNumber(project.incomeChangePercent);
        const impactScore = calculateImpactScore(project);
        const impactLevel = getImpactLevel(impactScore);

        return {
          cestCode: project.cestCode,
          title: project.title,
          province: project.province,
          provinceLabel:
            PROJECT_EXPORT_PROVINCE_NAMES[project.province] || project.province,
          year: project.year,
          municipality: project.municipality || "",
          barangay: project.barangay || "",
          communities: toProjectExportNumber(project.noOfCommunities),
          groupBeneficiaries: toProjectExportNumber(
            project.noOfGroupBeneficiaries,
          ),
          individualBeneficiaries: toProjectExportNumber(
            project.noOfIndividualBeneficiaries,
          ),
          maleBeneficiaries: toProjectExportNumber(
            project.individualBeneficiariesMale,
          ),
          femaleBeneficiaries: toProjectExportNumber(
            project.individualBeneficiariesFemale,
          ),
          pwdBeneficiaries: toProjectExportNumber(project.pwdBeneficiaries),
          seniorCitizens: toProjectExportNumber(
            project.seniorCitizenBeneficiaries,
          ),
          farmerBeneficiaries: toProjectExportNumber(
            project.farmerBeneficiaries,
          ),
          fisherfolkBeneficiaries: toProjectExportNumber(
            project.fisherfolkBeneficiaries,
          ),
          pdlBeneficiaries: toProjectExportNumber(
            project.personsDeprivedOfLiberty,
          ),
          fourPsHouseholds: toProjectExportNumber(project.noOf4PsBeneficiaries),
          incomeBefore: toProjectExportNumber(project.incomeBefore),
          incomeAfter: toProjectExportNumber(project.incomeAfter),
          incomeChangePercent: incomeChange,
          productionBefore: toProjectExportNumber(project.productionBefore),
          productionAfter: toProjectExportNumber(project.productionAfter),
          productionChangePercent: toProjectExportNumber(
            project.productionChangePercent,
          ),
          employmentBefore: toProjectExportNumber(project.employmentBefore),
          employmentAfter: toProjectExportNumber(project.employmentAfter),
          employmentChangePercent: toProjectExportNumber(
            project.employmentChangePercent,
          ),
          technologiesDeployed: parseProjectExportJsonArray(
            project.technologyDeployed,
          ).join("; "),
          cestEntryPoints: parseProjectExportJsonArray(
            project.cestEntryPoints,
          ).join("; "),
          impactScore,
          impactLevel,
          impactDescription: getImpactDescription(
            impactScore,
            totalBeneficiaries,
            incomeChange,
          ),
          accomplishments: project.accomplishments || "",
        };
      });

      const summaryMap = new Map<
        string,
        {
          provinceLabel: string;
          totalBeneficiaries: number;
          totalIncomeChange: number;
          highImpact: number;
          mediumImpact: number;
          lowImpact: number;
          minimalImpact: number;
          totalScore: number;
          total: number;
        }
      >();

      for (const row of rows) {
        const current = summaryMap.get(row.province) ?? {
          provinceLabel: row.provinceLabel,
          totalBeneficiaries: 0,
          totalIncomeChange: 0,
          highImpact: 0,
          mediumImpact: 0,
          lowImpact: 0,
          minimalImpact: 0,
          totalScore: 0,
          total: 0,
        };

        current.total += 1;
        current.totalBeneficiaries +=
          row.individualBeneficiaries + row.groupBeneficiaries;
        current.totalIncomeChange += row.incomeChangePercent;
        current.totalScore += row.impactScore;
        if (row.impactLevel === "High") current.highImpact += 1;
        if (row.impactLevel === "Medium") current.mediumImpact += 1;
        if (row.impactLevel === "Low") current.lowImpact += 1;
        if (row.impactLevel === "Minimal") current.minimalImpact += 1;
        summaryMap.set(row.province, current);
      }

      const summaryRows = Array.from(summaryMap.entries()).map(
        ([province, item]) => ({
          province,
          provinceLabel: item.provinceLabel,
          totalBeneficiaries: item.totalBeneficiaries,
          avgIncomeChange:
            item.total > 0
              ? Math.round(item.totalIncomeChange / item.total)
              : 0,
          highImpact: item.highImpact,
          mediumImpact: item.mediumImpact,
          lowImpact: item.lowImpact,
          minimalImpact: item.minimalImpact,
          avgImpactScore:
            item.total > 0 ? Math.round(item.totalScore / item.total) : 0,
          total: item.total,
        }),
      );

      return {
        rows,
        summaryRows,
      };
    },
    5 * 60 * 1000,
  );
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.REPORT_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_ECONOMIC_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const requestedProvinces = getRequestedProvinces(searchParams);
  const parsedYear = searchParams.get("year")
    ? Number.parseInt(searchParams.get("year")!, 10)
    : undefined;
  const year =
    typeof parsedYear === "number" && !Number.isNaN(parsedYear)
      ? parsedYear
      : undefined;
  const { rows, summaryRows } = await getImpactAssessmentExportData(
    {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    requestedProvinces,
    year,
  );
  const exportKey = JSON.stringify({
    role: session.user.role ?? null,
    province: session.user.province ?? null,
    requestedProvinces,
    year: year ?? null,
  });

  const buffer = await dbCache.get(
    `projectExport:file:impactAssessment:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("Impact Assessment"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "Municipality", key: "municipality", width: 18 },
        { header: "Barangay", key: "barangay", width: 18 },
        { header: "Communities Reached", key: "communities", width: 16 },
        { header: "Group Beneficiaries", key: "groupBeneficiaries", width: 16 },
        {
          header: "Individual Beneficiaries",
          key: "individualBeneficiaries",
          width: 18,
        },
        { header: "Male Beneficiaries", key: "maleBeneficiaries", width: 16 },
        {
          header: "Female Beneficiaries",
          key: "femaleBeneficiaries",
          width: 16,
        },
        { header: "PWD Beneficiaries", key: "pwdBeneficiaries", width: 14 },
        { header: "Senior Citizens", key: "seniorCitizens", width: 14 },
        {
          header: "Farmer Beneficiaries",
          key: "farmerBeneficiaries",
          width: 16,
        },
        {
          header: "Fisherfolk Beneficiaries",
          key: "fisherfolkBeneficiaries",
          width: 18,
        },
        { header: "PDL Beneficiaries", key: "pdlBeneficiaries", width: 14 },
        { header: "4Ps Households", key: "fourPsHouseholds", width: 16 },
        { header: "Income Before", key: "incomeBefore", width: 14 },
        { header: "Income After", key: "incomeAfter", width: 14 },
        { header: "Income Change %", key: "incomeChangePercent", width: 14 },
        { header: "Production Before", key: "productionBefore", width: 16 },
        { header: "Production After", key: "productionAfter", width: 16 },
        {
          header: "Production Change %",
          key: "productionChangePercent",
          width: 16,
        },
        { header: "Employment Before", key: "employmentBefore", width: 16 },
        { header: "Employment After", key: "employmentAfter", width: 16 },
        {
          header: "Employment Change %",
          key: "employmentChangePercent",
          width: 16,
        },
        {
          header: "Technologies Deployed",
          key: "technologiesDeployed",
          width: 40,
        },
        { header: "CEST Entry Points", key: "cestEntryPoints", width: 40 },
        { header: "Impact Score", key: "impactScore", width: 12 },
        { header: "Impact Level", key: "impactLevel", width: 12 },
        { header: "Impact Description", key: "impactDescription", width: 50 },
        { header: "Key Accomplishments", key: "accomplishments", width: 50 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      formatMoneyColumns(sheet, ["incomeBefore", "incomeAfter"]);

      sheet.addRows(
        rows.map((row) => ({
          cestCode: row.cestCode,
          title: row.title,
          province: row.provinceLabel,
          year: row.year,
          municipality: row.municipality,
          barangay: row.barangay,
          communities: row.communities,
          groupBeneficiaries: row.groupBeneficiaries,
          individualBeneficiaries: row.individualBeneficiaries,
          maleBeneficiaries: row.maleBeneficiaries,
          femaleBeneficiaries: row.femaleBeneficiaries,
          pwdBeneficiaries: row.pwdBeneficiaries,
          seniorCitizens: row.seniorCitizens,
          farmerBeneficiaries: row.farmerBeneficiaries,
          fisherfolkBeneficiaries: row.fisherfolkBeneficiaries,
          pdlBeneficiaries: row.pdlBeneficiaries,
          fourPsHouseholds: row.fourPsHouseholds,
          incomeBefore: row.incomeBefore,
          incomeAfter: row.incomeAfter,
          incomeChangePercent: row.incomeChangePercent,
          productionBefore: row.productionBefore,
          productionAfter: row.productionAfter,
          productionChangePercent: row.productionChangePercent,
          employmentBefore: row.employmentBefore,
          employmentAfter: row.employmentAfter,
          employmentChangePercent: row.employmentChangePercent,
          technologiesDeployed: row.technologiesDeployed,
          cestEntryPoints: row.cestEntryPoints,
          impactScore: row.impactScore,
          impactLevel: row.impactLevel,
          impactDescription: row.impactDescription,
          accomplishments: row.accomplishments,
        })),
      );

      const summarySheet = workbook.addWorksheet(
        sanitizeSheetName("Impact Summary"),
      );
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Total Beneficiaries", key: "totalBeneficiaries", width: 16 },
        { header: "Avg Income Change %", key: "avgIncomeChange", width: 18 },
        { header: "High Impact Projects", key: "highImpact", width: 18 },
        { header: "Medium Impact Projects", key: "mediumImpact", width: 20 },
        { header: "Low Impact Projects", key: "lowImpact", width: 16 },
        { header: "Minimal Impact Projects", key: "minimalImpact", width: 20 },
        { header: "Avg Impact Score", key: "avgImpactScore", width: 16 },
        { header: "Total Projects", key: "total", width: 12 },
      ];

      const sHeaderRow = summarySheet.getRow(1);
      sHeaderRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      sHeaderRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };

      summarySheet.addRows(
        summaryRows.map((summary) => ({
          province: summary.provinceLabel,
          totalBeneficiaries: summary.totalBeneficiaries,
          avgIncomeChange: summary.avgIncomeChange,
          highImpact: summary.highImpact,
          mediumImpact: summary.mediumImpact,
          lowImpact: summary.lowImpact,
          minimalImpact: summary.minimalImpact,
          avgImpactScore: summary.avgImpactScore,
          total: summary.total,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    IMPACT_ASSESSMENT_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "impact-assessment-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `impact-assessment-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
