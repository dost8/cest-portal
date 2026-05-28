import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { invalidateProjectCache } from "@/lib/db-cache";
import { invalidateReportCaches } from "@/lib/cache";
import { canAccessProvince, canCreateProject } from "@/lib/permissions";
import {
  getImportValue,
  parseImportBoolean,
  parseImportDate,
  parseImportNumber,
  parseImportString,
  parseImportStringList,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import { applyCompletedProjectLiquidationRule } from "@/lib/project-status";
import { stripHtml } from "@/lib/plain-text";
import { normalizeProjectTypeCode } from "@/config/checklist-templates";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";

function stringOrUndefined(value: string | null) {
  return value && value.trim() ? value : undefined;
}

function numberOrUndefined(value: number | null) {
  return value ?? undefined;
}

function dateOrUndefined(value: Date | null) {
  return value ?? undefined;
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });

  const user = {
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province,
    email: session.user.email,
  };

  if (!canCreateProject(user)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing projects.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "project import file",
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceSpreadsheetImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];

    try {
      const cestCode = parseImportString(row, ["cestCode", "cest code"]);
      const title = stripHtml(
        parseImportString(row, ["title", "projectTitle", "project title"]),
      );
      const province = parseImportString(row, ["province"]);
      const year = parseImportNumber(row, ["year"]);
      const hasGeo =
        parseImportNumber(row, ["latitude"]) !== null &&
        parseImportNumber(row, ["longitude"]) !== null;

      if (!cestCode) throw new Error("CEST code is required");
      if (!title) throw new Error("Project title is required");
      if (!province) throw new Error("Province is required");
      if (!year) throw new Error("Year is required");
      if (!canAccessProvince(user, province)) {
        throw new Error(`Cannot manage projects for ${province}`);
      }

      const lifecycleData = applyCompletedProjectLiquidationRule({
        status: parseImportString(row, ["status"]) || "ONGOING",
        liquidationStatus:
          parseImportString(row, ["liquidationStatus", "liquidation status"]) ||
          "FOR_LIQUIDATION",
      });

      const payload = {
        title,
        year,
        province,
        implementingAgency:
          parseImportString(row, [
            "implementingAgency",
            "implementing agency",
          ]) || "",
        projectLeader:
          parseImportString(row, ["projectLeader", "project leader"]) || "",
        projectLeaderEmail: stringOrUndefined(
          parseImportString(row, [
            "projectLeaderEmail",
            "project leader email",
          ]),
        ),
        projectLeaderMobile: stringOrUndefined(
          parseImportString(row, [
            "projectLeaderMobile",
            "project leader mobile",
          ]),
        ),
        secondaryImplementingAgency: stringOrUndefined(
          parseImportString(row, [
            "secondaryImplementingAgency",
            "secondary implementing agency",
            "second implementing agency",
            "co implementing agency",
          ]),
        ),
        secondaryProjectLeader: stringOrUndefined(
          parseImportString(row, [
            "secondaryProjectLeader",
            "secondary project leader",
            "second project leader",
            "co project leader",
          ]),
        ),
        secondaryProjectLeaderEmail: stringOrUndefined(
          parseImportString(row, [
            "secondaryProjectLeaderEmail",
            "secondary project leader email",
            "second project leader email",
            "co project leader email",
          ]),
        ),
        secondaryProjectLeaderMobile: stringOrUndefined(
          parseImportString(row, [
            "secondaryProjectLeaderMobile",
            "secondary project leader mobile",
            "second project leader mobile",
            "co project leader mobile",
          ]),
        ),
        agencyEmail: stringOrUndefined(
          parseImportString(row, ["agencyEmail", "agency email"]),
        ),
        agencyContactPerson: stringOrUndefined(
          parseImportString(row, [
            "agencyContactPerson",
            "agency contact person",
          ]),
        ),
        agencyMobile: stringOrUndefined(
          parseImportString(row, ["agencyMobile", "agency mobile"]),
        ),
        fundSource:
          parseImportString(row, ["fundSource", "fund source"]) || "DOST",
        amountDisbursed: numberOrUndefined(
          parseImportNumber(row, ["amountDisbursed", "amount disbursed"]),
        ),
        internallyManaged: stringOrUndefined(
          parseImportString(row, ["internallyManaged", "internally managed"]),
        ),
        projectType: normalizeProjectTypeCode(
          parseImportString(row, [
            "projectType",
            "project type",
            "type of project",
          ]),
        ),
        dostFunding:
          parseImportNumber(row, ["dostFunding", "dost funding"]) ?? 0,
        counterpartFundingSource: stringOrUndefined(
          parseImportString(row, [
            "counterpartFundingSource",
            "counterpart funding source",
          ]),
        ),
        counterpartFunding: numberOrUndefined(
          parseImportNumber(row, ["counterpartFunding", "counterpart funding"]),
        ),
        secondaryFundingSource: stringOrUndefined(
          parseImportString(row, [
            "secondaryFundingSource",
            "secondary funding source",
            "second proponent funding source",
            "co proponent funding source",
          ]),
        ),
        secondaryFunding: numberOrUndefined(
          parseImportNumber(row, [
            "secondaryFunding",
            "secondary funding",
            "second proponent funding",
            "co proponent funding",
          ]),
        ),
        totalFunding:
          parseImportNumber(row, ["totalFunding", "total funding"]) ?? 0,
        dateOfFundRelease: dateOrUndefined(
          parseImportDate(row, ["dateOfFundRelease", "date of fund release"]),
        ),
        checkLddapNo: stringOrUndefined(
          parseImportString(row, ["checkLddapNo", "check lddap no"]),
        ),
        projectStart: dateOrUndefined(
          parseImportDate(row, ["projectStart", "project start"]),
        ),
        projectEnd: dateOrUndefined(
          parseImportDate(row, ["projectEnd", "project end"]),
        ),
        extensionRealignment: stringOrUndefined(
          parseImportString(row, [
            "extensionRealignment",
            "extension realignment",
          ]),
        ),
        semestralDeadline: dateOrUndefined(
          parseImportDate(row, ["semestralDeadline", "semestral deadline"]),
        ),
        firstSemestralDeadline: stringOrUndefined(
          parseImportString(row, [
            "firstSemestralDeadline",
            "first semestral deadline",
          ]),
        ),
        secondSemestralDeadline: stringOrUndefined(
          parseImportString(row, [
            "secondSemestralDeadline",
            "second semestral deadline",
          ]),
        ),
        semestralReportingDeadline: dateOrUndefined(
          parseImportDate(row, [
            "semestralReportingDeadline",
            "semestral reporting deadline",
          ]),
        ),
        firstSemestralReport: stringOrUndefined(
          parseImportString(row, [
            "firstSemestralReport",
            "first semestral report",
          ]),
        ),
        secondSemestralReport: stringOrUndefined(
          parseImportString(row, [
            "secondSemestralReport",
            "second semestral report",
          ]),
        ),
        liquidationDueDate: dateOrUndefined(
          parseImportDate(row, ["liquidationDueDate", "liquidation due date"]),
        ),
        status: lifecycleData.status,
        liquidationStatus: lifecycleData.liquidationStatus,
        donationStatus:
          parseImportString(row, ["donationStatus", "donation status"]) ||
          "NOT_APPLICABLE",
        technologyDeployed: JSON.stringify(
          parseImportStringList(row, [
            "technologyDeployed",
            "technology deployed",
          ]),
        ),
        noOfTechnologiesDeployed: numberOrUndefined(
          parseImportNumber(row, [
            "noOfTechnologiesDeployed",
            "no of technologies deployed",
          ]),
        ),
        specificTechDeployed: stringOrUndefined(
          parseImportString(row, [
            "specificTechDeployed",
            "specific tech deployed",
          ]),
        ),
        cestEntryPoints: JSON.stringify(
          parseImportStringList(row, ["cestEntryPoints", "cest entry points"]),
        ),
        cestHealth: parseImportBoolean(row, ["cestHealth", "cest health"]),
        cestEconomic: parseImportBoolean(row, [
          "cestEconomic",
          "cest economic",
        ]),
        cestDrrm: parseImportBoolean(row, ["cestDrrm", "cest drrm"]),
        cestEnvironmental: parseImportBoolean(row, [
          "cestEnvironmental",
          "cest environmental",
        ]),
        cestHrd: parseImportBoolean(row, ["cestHrd", "cest hrd"]),
        trainingToBeConducted: stringOrUndefined(
          parseImportString(row, [
            "trainingToBeConducted",
            "training to be conducted",
          ]),
        ),
        nameOfGroupBeneficiaries: stringOrUndefined(
          parseImportString(row, [
            "nameOfGroupBeneficiaries",
            "name of group beneficiaries",
          ]),
        ),
        isGIDA: parseImportBoolean(row, ["isGIDA", "is gida"]),
        isConflictArea: parseImportBoolean(row, [
          "isConflictArea",
          "is conflict area",
        ]),
        isWomensOrg: parseImportBoolean(row, ["isWomensOrg", "is womens org"]),
        isIndigenousPeople: parseImportBoolean(row, [
          "isIndigenousPeople",
          "is indigenous people",
        ]),
        isMarginalizedCommunity: parseImportBoolean(row, [
          "isMarginalizedCommunity",
          "is marginalized community",
        ]),
        noOfCommunities: numberOrUndefined(
          parseImportNumber(row, ["noOfCommunities", "no of communities"]),
        ),
        noOfGroupBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "noOfGroupBeneficiaries",
            "no of group beneficiaries",
          ]),
        ),
        individualBeneficiariesMale: numberOrUndefined(
          parseImportNumber(row, [
            "individualBeneficiariesMale",
            "individual beneficiaries male",
          ]),
        ),
        individualBeneficiariesFemale: numberOrUndefined(
          parseImportNumber(row, [
            "individualBeneficiariesFemale",
            "individual beneficiaries female",
          ]),
        ),
        noOfIndividualBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "noOfIndividualBeneficiaries",
            "no of individual beneficiaries",
          ]),
        ),
        pwdBeneficiaries: numberOrUndefined(
          parseImportNumber(row, ["pwdBeneficiaries", "pwd beneficiaries"]),
        ),
        seniorCitizenBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "seniorCitizenBeneficiaries",
            "senior citizen beneficiaries",
          ]),
        ),
        farmerBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "farmerBeneficiaries",
            "farmer beneficiaries",
          ]),
        ),
        fisherfolkBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "fisherfolkBeneficiaries",
            "fisherfolk beneficiaries",
          ]),
        ),
        personsDeprivedOfLiberty: numberOrUndefined(
          parseImportNumber(row, [
            "personsDeprivedOfLiberty",
            "persons deprived of liberty",
          ]),
        ),
        fourPsCount: numberOrUndefined(
          parseImportNumber(row, ["fourPsCount", "4ps count"]),
        ),
        noOf4PsBeneficiaries: numberOrUndefined(
          parseImportNumber(row, [
            "noOf4PsBeneficiaries",
            "no of 4ps beneficiaries",
          ]),
        ),
        incomeBefore: numberOrUndefined(
          parseImportNumber(row, ["incomeBefore", "income before"]),
        ),
        incomeAfter: numberOrUndefined(
          parseImportNumber(row, ["incomeAfter", "income after"]),
        ),
        incomeChangePercent: numberOrUndefined(
          parseImportNumber(row, [
            "incomeChangePercent",
            "income change percent",
          ]),
        ),
        productionBefore: numberOrUndefined(
          parseImportNumber(row, ["productionBefore", "production before"]),
        ),
        productionAfter: numberOrUndefined(
          parseImportNumber(row, ["productionAfter", "production after"]),
        ),
        productionChangePercent: numberOrUndefined(
          parseImportNumber(row, [
            "productionChangePercent",
            "production change percent",
          ]),
        ),
        employmentBefore: numberOrUndefined(
          parseImportNumber(row, ["employmentBefore", "employment before"]),
        ),
        employmentAfter: numberOrUndefined(
          parseImportNumber(row, ["employmentAfter", "employment after"]),
        ),
        employmentChangePercent: numberOrUndefined(
          parseImportNumber(row, [
            "employmentChangePercent",
            "employment change percent",
          ]),
        ),
        dateLiquidated: dateOrUndefined(
          parseImportDate(row, ["dateLiquidated", "date liquidated"]),
        ),
        amountLiquidated: numberOrUndefined(
          parseImportNumber(row, ["amountLiquidated", "amount liquidated"]),
        ),
        unexpendedBudget: numberOrUndefined(
          parseImportNumber(row, ["unexpendedBudget", "unexpended budget"]),
        ),
        utilizationOfFundsStatus: stringOrUndefined(
          parseImportString(row, [
            "utilizationOfFundsStatus",
            "utilization of funds status",
          ]),
        ),
        utilizationRate: numberOrUndefined(
          parseImportNumber(row, ["utilizationRate", "utilization rate"]),
        ),
        driveLink: stringOrUndefined(
          parseImportString(row, ["driveLink", "drive link"]),
        ),
        objectives: stringOrUndefined(parseImportString(row, ["objectives"])),
        accomplishments: stringOrUndefined(
          parseImportString(row, ["accomplishments"]),
        ),
        impactToLocality: stringOrUndefined(
          parseImportString(row, ["impactToLocality", "impact to locality"]),
        ),
        remarks: stringOrUndefined(parseImportString(row, ["remarks"])),
        isDraft: parseImportBoolean(row, ["isDraft", "is draft"], false),
        latitude: numberOrUndefined(parseImportNumber(row, ["latitude"])),
        longitude: numberOrUndefined(parseImportNumber(row, ["longitude"])),
        municipality: stringOrUndefined(
          parseImportString(row, ["municipality"]),
        ),
        barangay: stringOrUndefined(parseImportString(row, ["barangay"])),
        locationDescription: stringOrUndefined(
          parseImportString(row, [
            "locationDescription",
            "location description",
          ]),
        ),
        geoTagMethod: stringOrUndefined(
          getImportValue(row, ["geoTagMethod", "geo tag method"]).toUpperCase(),
        ),
        geoTaggedAt: hasGeo ? new Date() : undefined,
        geoTaggedBy: hasGeo ? session.user.name : undefined,
      };

      const existing = await prisma.project.findUnique({
        where: { cestCode },
        select: { id: true },
      });

      if (existing) {
        await prisma.project.update({
          where: { id: existing.id },
          data: payload,
        });
      } else {
        await prisma.project.create({
          data: {
            cestCode,
            ...payload,
          },
        });
      }

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateProjectCache();
  invalidateReportCaches();
  await logSpreadsheetImport(req, session as any, "projects", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
