import { dbCache } from "@/lib/db-cache";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { User } from "@/lib/types";
import { stripHtml } from "@/lib/plain-text";
import {
  getBeneficiaryTypeWhere,
  getCestEntryPointWhere,
} from "@/lib/project-analytics-filters";

const PROJECT_EXPORT_TTL = 5 * 60 * 1000;

type ProjectExportViewer = {
  id: string;
  role: string;
  province?: string | null;
  email?: string | null;
};

type ProjectExportFilters = {
  requestedProvinces?: string[];
  year?: number;
  startDate?: Date;
  endDate?: Date;
  status?: string;
  liquidationStatus?: string;
  donationStatus?: string;
  fundSource?: string;
  cestEntryPoint?: string;
  beneficiaryType?: string;
  search?: string;
};

const PROVINCE_NAMES: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
};

const DETAILED_PROJECT_EXPORT_SELECT = {
  province: true,
  cestCode: true,
  title: true,
  year: true,
  implementingAgency: true,
  projectLeader: true,
  secondaryImplementingAgency: true,
  secondaryProjectLeader: true,
  dateOfFundRelease: true,
  checkLddapNo: true,
  fundSource: true,
  projectStart: true,
  projectEnd: true,
  extensionRealignment: true,
  status: true,
  liquidationDueDate: true,
  firstSemestralDeadline: true,
  secondSemestralDeadline: true,
  amountDisbursed: true,
  internallyManaged: true,
  dostFunding: true,
  counterpartFundingSource: true,
  counterpartFunding: true,
  secondaryFundingSource: true,
  secondaryFunding: true,
  totalFunding: true,
  driveLink: true,
  municipality: true,
  barangay: true,
  nameOfGroupBeneficiaries: true,
  isGIDA: true,
  isConflictArea: true,
  isWomensOrg: true,
  isIndigenousPeople: true,
  isMarginalizedCommunity: true,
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
  noOfTechnologiesDeployed: true,
  technologyDeployed: true,
  cestEntryPoints: true,
  incomeBefore: true,
  incomeAfter: true,
  incomeChangePercent: true,
  productionBefore: true,
  productionAfter: true,
  productionChangePercent: true,
  employmentBefore: true,
  employmentAfter: true,
  employmentChangePercent: true,
  dateLiquidated: true,
  amountLiquidated: true,
  liquidationStatus: true,
  unexpendedBudget: true,
  utilizationOfFundsStatus: true,
  donationStatus: true,
  impactToLocality: true,
  remarks: true,
  objectives: true,
  accomplishments: true,
} as const;

const COMPACT_PROJECT_EXPORT_SELECT = {
  province: true,
  cestCode: true,
  title: true,
  year: true,
  implementingAgency: true,
  projectLeader: true,
  secondaryImplementingAgency: true,
  secondaryProjectLeader: true,
  status: true,
  projectStart: true,
  projectEnd: true,
  dostFunding: true,
  totalFunding: true,
  amountDisbursed: true,
  noOfIndividualBeneficiaries: true,
  cestEntryPoints: true,
  technologyDeployed: true,
} as const;

export interface BudgetUtilizationExportRow {
  cestCode: string;
  title: string;
  province: string;
  provinceLabel: string;
  year: number;
  dostFunding: number;
  counterpartFunding: number;
  totalFunding: number;
  amountDisbursed: number;
  internallyManaged: number;
  amountLiquidated: number;
  unexpendedBudget: number;
  utilizationRate: number;
  liquidationRate: number;
  fundReleaseDate: string;
  liquidationDate: string;
  utilizationStatus: string;
  liquidationStatus: string;
  budgetEfficiency: "High" | "Medium" | "Low";
}

export interface BudgetUtilizationProvinceSummaryRow {
  province: string;
  provinceLabel: string;
  totalDost: number;
  totalLiquidated: number;
  avgUtilization: number;
  highEfficiency: number;
  mediumEfficiency: number;
  lowEfficiency: number;
  total: number;
}

export interface BeneficiaryExportRow {
  cestCode: string;
  title: string;
  province: string;
  provinceLabel: string;
  year: number;
  municipality: string;
  barangay: string;
  groupName: string;
  isGIDA: string;
  isConflictArea: string;
  isWomensOrg: string;
  isIndigenousPeople: string;
  isMarginalized: string;
  communities: number | null;
  groups: number | null;
  male: number | null;
  female: number | null;
  total: number | null;
  pwd: number | null;
  senior: number | null;
  farmers: number | null;
  fisherfolk: number | null;
  pdl: number | null;
  fourPs: number | null;
  fourPsHH: number | null;
}

export interface DetailedProjectExportRow {
  provinceCode: string;
  provinceLabel: string;
  cestCode: string;
  title: string;
  year: number;
  implementingAgency: string;
  projectLeader: string;
  secondaryImplementingAgency: string;
  secondaryProjectLeader: string;
  dateOfFundRelease: string;
  checkLddapNo: string;
  fundSource: string;
  projectStart: string;
  projectEnd: string;
  extensionRealignment: string;
  status: string;
  liquidationDueDate: string;
  firstSemestralDeadline: string;
  secondSemestralDeadline: string;
  amountDisbursed: number | null;
  internallyManaged: number | null;
  dostFunding: number;
  counterpartFundingSource: string;
  counterpartFunding: number | null;
  secondaryFundingSource: string;
  secondaryFunding: number | null;
  totalFunding: number;
  driveLink: string;
  municipality: string;
  barangay: string;
  nameOfGroupBeneficiaries: string;
  isGIDA: string;
  isConflictArea: string;
  isWomensOrg: string;
  isIndigenousPeople: string;
  isMarginalizedCommunity: string;
  noOfCommunities: number | null;
  noOfGroupBeneficiaries: number | null;
  individualBeneficiariesMale: number | null;
  individualBeneficiariesFemale: number | null;
  noOfIndividualBeneficiaries: number | null;
  pwdBeneficiaries: number | null;
  seniorCitizenBeneficiaries: number | null;
  farmerBeneficiaries: number | null;
  fisherfolkBeneficiaries: number | null;
  personsDeprivedOfLiberty: number | null;
  noOf4PsBeneficiaries: number | null;
  noOfTechnologiesDeployed: number;
  technologyDeployed: string;
  epHealth: string;
  epEcon: string;
  epDRRM: string;
  epEnv: string;
  epHRD: string;
  incomeBefore: number | null;
  incomeAfter: number | null;
  incomeChangePercent: number | null;
  productionBefore: number | null;
  productionAfter: number | null;
  productionChangePercent: number | null;
  employmentBefore: string | number | null;
  employmentAfter: string | number | null;
  employmentChangePercent: number | null;
  dateLiquidated: string;
  amountLiquidated: number | null;
  liquidationStatus: string;
  unexpendedBudget: number | null;
  utilizationOfFundsStatus: string;
  donationStatus: string;
  impactToLocality: string;
  remarks: string;
  objectives: string;
  accomplishments: string;
}

export interface DetailedProjectProvinceSummaryRow {
  province: string;
  count: number;
  dostFunding: number;
  totalFunding: number;
  ongoing: number;
  completed: number;
  communities: number;
  beneficiaries: number;
}

export interface CompactProjectExportRow {
  province: string;
  cestCode: string;
  title: string;
  year: number;
  implementingAgency: string;
  projectLeader: string;
  secondaryImplementingAgency: string;
  secondaryProjectLeader: string;
  status: string;
  projectStart: string;
  projectEnd: string;
  dostFunding: number;
  totalFunding: number;
  amountDisbursed: number;
  noOfIndividualBeneficiaries: number;
  cestEntryPoints: string[];
  technologyDeployed: string[];
}

function formatDate(value: Date | null | undefined) {
  return value ? value.toISOString().split("T")[0] : "";
}

function formatProvinceLabel(province: string) {
  return PROVINCE_NAMES[province] || province;
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }

  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function normalizeStatus(value: unknown) {
  return String(value || "").replace(/_/g, " ");
}

function getEffectiveProjectWhere(
  user: ProjectExportViewer,
  {
    requestedProvinces,
    year,
    startDate,
    endDate,
    status,
    liquidationStatus,
    donationStatus,
    fundSource,
    cestEntryPoint,
    beneficiaryType,
    search,
  }: ProjectExportFilters = {},
) {
  const visibilityFilter = getProjectVisibilityFilter(user as User);
  const scopedProvince =
    typeof visibilityFilter.province === "string"
      ? visibilityFilter.province
      : undefined;

  const effectiveProvinceFilter = scopedProvince
    ? scopedProvince
    : requestedProvinces?.length
      ? requestedProvinces.length === 1
        ? requestedProvinces[0]
        : { in: requestedProvinces }
      : undefined;

  const andClauses: unknown[] = [];
  const where: Record<string, unknown> = {
    deleted: false,
  };

  if ("OR" in visibilityFilter) {
    andClauses.push(visibilityFilter);
  } else {
    Object.assign(where, visibilityFilter);
  }

  if (effectiveProvinceFilter) {
    where.province = effectiveProvinceFilter;
  }

  if (typeof year === "number" && !Number.isNaN(year)) {
    where.year = year;
  }

  if (startDate || endDate) {
    where.createdAt = {
      ...(startDate && { gte: startDate }),
      ...(endDate && { lte: endDate }),
    };
  }

  if (status) {
    where.status = status;
  }

  if (liquidationStatus) {
    where.liquidationStatus = liquidationStatus;
  }

  if (donationStatus) {
    where.donationStatus = donationStatus;
  }

  if (fundSource) {
    where.fundSource = { contains: fundSource, mode: "insensitive" };
  }

  const cestEntryPointWhere = getCestEntryPointWhere(cestEntryPoint);
  if (cestEntryPointWhere) Object.assign(where, cestEntryPointWhere);

  const beneficiaryTypeWhere = getBeneficiaryTypeWhere(beneficiaryType);
  if (beneficiaryTypeWhere) Object.assign(where, beneficiaryTypeWhere);

  if (search) {
    andClauses.push({
      OR: [
        { cestCode: { contains: search, mode: "insensitive" } },
        { title: { contains: search, mode: "insensitive" } },
        { projectLeader: { contains: search, mode: "insensitive" } },
        { secondaryProjectLeader: { contains: search, mode: "insensitive" } },
        { implementingAgency: { contains: search, mode: "insensitive" } },
        {
          secondaryImplementingAgency: {
            contains: search,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  return {
    where,
    visibilityFilter,
    scopedProvince,
    effectiveRequestedProvinces: scopedProvince
      ? [scopedProvince]
      : (requestedProvinces ?? []),
    effectiveFilters: {
      year: typeof year === "number" && !Number.isNaN(year) ? year : null,
      startDate: startDate?.toISOString() ?? null,
      endDate: endDate?.toISOString() ?? null,
      status: status ?? null,
      liquidationStatus: liquidationStatus ?? null,
      donationStatus: donationStatus ?? null,
      fundSource: fundSource ?? null,
      cestEntryPoint: cestEntryPoint ?? null,
      beneficiaryType: beneficiaryType ?? null,
      search: search ?? null,
    },
  };
}

export async function getBudgetUtilizationExportData(
  user: ProjectExportViewer,
  requestedProvinces?: string[],
  year?: number,
) {
  const {
    where,
    visibilityFilter,
    effectiveRequestedProvinces,
    effectiveFilters,
  } = getEffectiveProjectWhere(user, {
    requestedProvinces,
    year,
  });

  return dbCache.get(
    `projectExport:budgetUtilization:${JSON.stringify({
      visibilityFilter,
      requestedProvinces: effectiveRequestedProvinces,
      ...effectiveFilters,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: where as any,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
        select: {
          cestCode: true,
          title: true,
          province: true,
          year: true,
          dostFunding: true,
          counterpartFunding: true,
          totalFunding: true,
          amountDisbursed: true,
          internallyManaged: true,
          amountLiquidated: true,
          unexpendedBudget: true,
          secondaryFunding: true,
          utilizationOfFundsStatus: true,
          liquidationStatus: true,
          dateOfFundRelease: true,
          dateLiquidated: true,
        },
      });

      const rows: BudgetUtilizationExportRow[] = [];
      const provinceSummaries = new Map<
        string,
        BudgetUtilizationProvinceSummaryRow
      >();

      for (const project of projects) {
        const provinceLabel = formatProvinceLabel(project.province);
        const dostFunding = Number(project.dostFunding || 0);
        const amountLiquidated = Number(project.amountLiquidated || 0);
        const utilizationRate =
          dostFunding > 0
            ? Math.round((amountLiquidated / dostFunding) * 100)
            : 0;
        const liquidationRate = utilizationRate;
        const budgetEfficiency =
          utilizationRate >= 80
            ? "High"
            : utilizationRate >= 50
              ? "Medium"
              : "Low";

        rows.push({
          cestCode: project.cestCode,
          title: stripHtml(project.title),
          province: project.province,
          provinceLabel,
          year: project.year,
          dostFunding,
          counterpartFunding:
            Number(project.counterpartFunding || 0) +
            Number(project.secondaryFunding || 0),
          totalFunding: Number(project.totalFunding || 0),
          amountDisbursed: Number(project.amountDisbursed || 0),
          internallyManaged: Number(project.internallyManaged || 0),
          amountLiquidated,
          unexpendedBudget: Number(project.unexpendedBudget || 0),
          utilizationRate,
          liquidationRate,
          fundReleaseDate: formatDate(project.dateOfFundRelease),
          liquidationDate: formatDate(project.dateLiquidated),
          utilizationStatus: project.utilizationOfFundsStatus || "",
          liquidationStatus:
            project.liquidationStatus?.replace(/_/g, " ") || "",
          budgetEfficiency,
        });

        const summary = provinceSummaries.get(project.province) ?? {
          province: project.province,
          provinceLabel,
          totalDost: 0,
          totalLiquidated: 0,
          avgUtilization: 0,
          highEfficiency: 0,
          mediumEfficiency: 0,
          lowEfficiency: 0,
          total: 0,
        };

        summary.totalDost += dostFunding;
        summary.totalLiquidated += amountLiquidated;
        summary.total += 1;
        if (budgetEfficiency === "High") summary.highEfficiency += 1;
        if (budgetEfficiency === "Medium") summary.mediumEfficiency += 1;
        if (budgetEfficiency === "Low") summary.lowEfficiency += 1;
        summary.avgUtilization =
          summary.totalDost > 0
            ? Math.round((summary.totalLiquidated / summary.totalDost) * 100)
            : 0;

        provinceSummaries.set(project.province, summary);
      }

      return {
        rows,
        summaryRows: Array.from(provinceSummaries.values()),
      };
    },
    PROJECT_EXPORT_TTL,
  );
}

export async function getBeneficiaryExportData(
  user: ProjectExportViewer,
  requestedProvinces?: string[],
  year?: number,
) {
  const {
    where,
    visibilityFilter,
    effectiveRequestedProvinces,
    effectiveFilters,
  } = getEffectiveProjectWhere(user, {
    requestedProvinces,
    year,
  });

  return dbCache.get(
    `projectExport:beneficiaries:${JSON.stringify({
      visibilityFilter,
      requestedProvinces: effectiveRequestedProvinces,
      ...effectiveFilters,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: where as any,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
        select: {
          cestCode: true,
          title: true,
          province: true,
          year: true,
          municipality: true,
          barangay: true,
          nameOfGroupBeneficiaries: true,
          isGIDA: true,
          isConflictArea: true,
          isWomensOrg: true,
          isIndigenousPeople: true,
          isMarginalizedCommunity: true,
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
          fourPsCount: true,
          noOf4PsBeneficiaries: true,
        },
      });

      return projects.map<BeneficiaryExportRow>((project) => ({
        cestCode: project.cestCode,
        title: stripHtml(project.title),
        province: project.province,
        provinceLabel: formatProvinceLabel(project.province),
        year: project.year,
        municipality: project.municipality || "",
        barangay: project.barangay || "",
        groupName: project.nameOfGroupBeneficiaries || "",
        isGIDA: project.isGIDA ? "Yes" : "No",
        isConflictArea: project.isConflictArea ? "Yes" : "No",
        isWomensOrg: project.isWomensOrg ? "Yes" : "No",
        isIndigenousPeople: project.isIndigenousPeople ? "Yes" : "No",
        isMarginalized: project.isMarginalizedCommunity ? "Yes" : "No",
        communities: project.noOfCommunities,
        groups: project.noOfGroupBeneficiaries,
        male: project.individualBeneficiariesMale,
        female: project.individualBeneficiariesFemale,
        total: project.noOfIndividualBeneficiaries,
        pwd: project.pwdBeneficiaries,
        senior: project.seniorCitizenBeneficiaries,
        farmers: project.farmerBeneficiaries,
        fisherfolk: project.fisherfolkBeneficiaries,
        pdl: project.personsDeprivedOfLiberty,
        fourPs: project.fourPsCount,
        fourPsHH: project.noOf4PsBeneficiaries,
      }));
    },
    PROJECT_EXPORT_TTL,
  );
}

function buildDetailedProjectRow(project: any): DetailedProjectExportRow {
  const technologyList = parseJsonArray(project.technologyDeployed);
  const entryPoints = parseJsonArray(project.cestEntryPoints)
    .map((value) => value.toLowerCase())
    .join(" ");

  return {
    provinceCode: project.province,
    provinceLabel: formatProvinceLabel(project.province),
    cestCode: project.cestCode,
    title: stripHtml(project.title),
    year: project.year,
    implementingAgency: project.implementingAgency || "",
    projectLeader: project.projectLeader || "",
    secondaryImplementingAgency: project.secondaryImplementingAgency || "",
    secondaryProjectLeader: project.secondaryProjectLeader || "",
    dateOfFundRelease: formatDate(project.dateOfFundRelease),
    checkLddapNo: project.checkLddapNo || "",
    fundSource: project.fundSource || "",
    projectStart: formatDate(project.projectStart),
    projectEnd: formatDate(project.projectEnd),
    extensionRealignment: project.extensionRealignment || "",
    status: project.status,
    liquidationDueDate: formatDate(project.liquidationDueDate),
    firstSemestralDeadline: project.firstSemestralDeadline || "",
    secondSemestralDeadline: project.secondSemestralDeadline || "",
    amountDisbursed:
      project.amountDisbursed == null ? null : Number(project.amountDisbursed),
    internallyManaged:
      project.internallyManaged == null
        ? null
        : Number(project.internallyManaged),
    dostFunding: Number(project.dostFunding || 0),
    counterpartFundingSource: project.counterpartFundingSource || "",
    counterpartFunding:
      project.counterpartFunding == null
        ? null
        : Number(project.counterpartFunding),
    secondaryFundingSource: project.secondaryFundingSource || "",
    secondaryFunding:
      project.secondaryFunding == null
        ? null
        : Number(project.secondaryFunding),
    totalFunding: Number(project.totalFunding || 0),
    driveLink: project.driveLink || "",
    municipality: project.municipality || "",
    barangay: project.barangay || "",
    nameOfGroupBeneficiaries: project.nameOfGroupBeneficiaries || "",
    isGIDA: project.isGIDA ? "TRUE" : "FALSE",
    isConflictArea: project.isConflictArea ? "TRUE" : "FALSE",
    isWomensOrg: project.isWomensOrg ? "TRUE" : "FALSE",
    isIndigenousPeople: project.isIndigenousPeople ? "TRUE" : "FALSE",
    isMarginalizedCommunity: project.isMarginalizedCommunity ? "TRUE" : "FALSE",
    noOfCommunities: project.noOfCommunities,
    noOfGroupBeneficiaries: project.noOfGroupBeneficiaries,
    individualBeneficiariesMale: project.individualBeneficiariesMale,
    individualBeneficiariesFemale: project.individualBeneficiariesFemale,
    noOfIndividualBeneficiaries: project.noOfIndividualBeneficiaries,
    pwdBeneficiaries: project.pwdBeneficiaries,
    seniorCitizenBeneficiaries: project.seniorCitizenBeneficiaries,
    farmerBeneficiaries: project.farmerBeneficiaries,
    fisherfolkBeneficiaries: project.fisherfolkBeneficiaries,
    personsDeprivedOfLiberty: project.personsDeprivedOfLiberty,
    noOf4PsBeneficiaries: project.noOf4PsBeneficiaries,
    noOfTechnologiesDeployed:
      project.noOfTechnologiesDeployed ?? technologyList.length,
    technologyDeployed: technologyList.join("; "),
    epHealth: entryPoints.includes("health") ? "TRUE" : "FALSE",
    epEcon: entryPoints.includes("economic") ? "TRUE" : "FALSE",
    epDRRM:
      entryPoints.includes("disaster") || entryPoints.includes("drrm")
        ? "TRUE"
        : "FALSE",
    epEnv: entryPoints.includes("environment") ? "TRUE" : "FALSE",
    epHRD: entryPoints.includes("human") ? "TRUE" : "FALSE",
    incomeBefore:
      project.incomeBefore == null ? null : Number(project.incomeBefore),
    incomeAfter:
      project.incomeAfter == null ? null : Number(project.incomeAfter),
    incomeChangePercent:
      project.incomeChangePercent == null
        ? null
        : Number(project.incomeChangePercent),
    productionBefore:
      project.productionBefore == null
        ? null
        : Number(project.productionBefore),
    productionAfter:
      project.productionAfter == null ? null : Number(project.productionAfter),
    productionChangePercent:
      project.productionChangePercent == null
        ? null
        : Number(project.productionChangePercent),
    employmentBefore: project.employmentBefore ?? null,
    employmentAfter: project.employmentAfter ?? null,
    employmentChangePercent:
      project.employmentChangePercent == null
        ? null
        : Number(project.employmentChangePercent),
    dateLiquidated: formatDate(project.dateLiquidated),
    amountLiquidated:
      project.amountLiquidated == null
        ? null
        : Number(project.amountLiquidated),
    liquidationStatus: normalizeStatus(project.liquidationStatus),
    unexpendedBudget:
      project.unexpendedBudget == null
        ? null
        : Number(project.unexpendedBudget),
    utilizationOfFundsStatus: project.utilizationOfFundsStatus || "",
    donationStatus: normalizeStatus(project.donationStatus),
    impactToLocality: project.impactToLocality || "",
    remarks: project.remarks || "",
    objectives: project.objectives || "",
    accomplishments: project.accomplishments || "",
  };
}

export async function getDetailedProjectExportData(
  user: ProjectExportViewer,
  filters: ProjectExportFilters = {},
) {
  const {
    where,
    visibilityFilter,
    effectiveRequestedProvinces,
    effectiveFilters,
  } = getEffectiveProjectWhere(user, filters);

  return dbCache.get(
    `projectExport:detailed:${JSON.stringify({
      visibilityFilter,
      requestedProvinces: effectiveRequestedProvinces,
      ...effectiveFilters,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: where as any,
        select: DETAILED_PROJECT_EXPORT_SELECT,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
      });

      const rows: DetailedProjectExportRow[] = [];
      const provinceGroups: Record<string, DetailedProjectExportRow[]> = {};
      const provinceSummaries = new Map<
        string,
        DetailedProjectProvinceSummaryRow
      >();

      for (const project of projects) {
        const row = buildDetailedProjectRow(project);
        rows.push(row);

        if (!provinceGroups[row.provinceCode]) {
          provinceGroups[row.provinceCode] = [];
        }
        provinceGroups[row.provinceCode].push(row);

        const summary = provinceSummaries.get(row.provinceCode) ?? {
          province: row.provinceLabel,
          count: 0,
          dostFunding: 0,
          totalFunding: 0,
          ongoing: 0,
          completed: 0,
          communities: 0,
          beneficiaries: 0,
        };

        summary.count += 1;
        summary.dostFunding += row.dostFunding;
        summary.totalFunding += row.totalFunding;
        summary.ongoing += row.status === "ONGOING" ? 1 : 0;
        summary.completed += row.status === "COMPLETED" ? 1 : 0;
        summary.communities += row.noOfCommunities ?? 0;
        summary.beneficiaries += row.noOfIndividualBeneficiaries ?? 0;
        provinceSummaries.set(row.provinceCode, summary);
      }

      return {
        rows,
        provinceGroups,
        provinceSummaries: Array.from(provinceSummaries.values()),
      };
    },
    PROJECT_EXPORT_TTL,
  );
}

export async function getCompactProjectExportData(
  user: ProjectExportViewer,
  {
    ids,
    requestedProvinces,
    year,
  }: {
    ids?: string[];
    requestedProvinces?: string[];
    year?: number;
  },
) {
  const { where, visibilityFilter, effectiveRequestedProvinces } =
    getEffectiveProjectWhere(user, {
      requestedProvinces,
      year,
    });

  if (ids?.length) {
    where.id = { in: ids };
  }

  return dbCache.get(
    `projectExport:compact:${JSON.stringify({
      visibilityFilter,
      requestedProvinces: effectiveRequestedProvinces,
      year: year ?? null,
      ids: ids ?? [],
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: where as any,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
        select: COMPACT_PROJECT_EXPORT_SELECT,
      });

      return projects.map<CompactProjectExportRow>((project) => ({
        province: project.province,
        cestCode: project.cestCode,
        title: stripHtml(project.title),
        year: project.year,
        implementingAgency: project.implementingAgency || "",
        projectLeader: project.projectLeader || "",
        secondaryImplementingAgency: project.secondaryImplementingAgency || "",
        secondaryProjectLeader: project.secondaryProjectLeader || "",
        status: project.status,
        projectStart: formatDate(project.projectStart),
        projectEnd: formatDate(project.projectEnd),
        dostFunding: Number(project.dostFunding || 0),
        totalFunding: Number(project.totalFunding || 0),
        amountDisbursed: Number(project.amountDisbursed || 0),
        noOfIndividualBeneficiaries: Number(
          project.noOfIndividualBeneficiaries || 0,
        ),
        cestEntryPoints: parseJsonArray(project.cestEntryPoints),
        technologyDeployed: parseJsonArray(project.technologyDeployed),
      }));
    },
    PROJECT_EXPORT_TTL,
  );
}
