import { Prisma } from "@prisma/client";
import { reportCache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import {
  BENEFICIARY_TYPE_FILTERS,
  CEST_ENTRY_POINT_FILTERS,
} from "@/lib/project-analytics-filters";

export interface ReportsProvinceData {
  province: string;
  count: number;
  fundedProjects: number;
  ongoingProjects: number;
  dostFunding: number;
  counterpartFunding: number;
  totalFunding: number;
  amountLiquidated: number;
  unliquidatedBalance: number;
  beneficiaries: number;
  utilizationRate: number;
  liquidationRate: number;
  pendingLiquidations: number;
  overdueSemestralReports: number;
  overdueLiquidations: number;
  projectsWithoutLiquidationDueDate: number;
  complianceRate: number;
}

export interface ReportsYearData {
  year: number;
  count: number;
  funding: number;
  liquidated: number;
  unliquidatedBalance: number;
  beneficiaries: number;
}

export interface ReportsBeneficiaryData {
  communities: number;
  groups: number;
  individuals: number;
  fourPs: number;
}

export interface ReportsComponentAnalyticsData {
  key: string;
  label: string;
  projectFilter: string;
  projectCount: number;
  communities: number;
  groups: number;
  beneficiaries: number;
  fourPs: number;
  dostFunding: number;
  totalFunding: number;
  provinceBreakdown: Record<
    string,
    {
      projectCount: number;
      communities: number;
      groups: number;
      beneficiaries: number;
      fourPs: number;
      dostFunding: number;
      totalFunding: number;
    }
  >;
}

export interface ReportsBeneficiaryAnalyticsData {
  key: string;
  label: string;
  projectFilter: string;
  projectCount: number;
  beneficiaries: number;
  dostFunding: number;
  provinceBreakdown: Record<
    string,
    {
      projectCount: number;
      beneficiaries: number;
      dostFunding: number;
    }
  >;
}

export interface ReportsAccountingSummaryData {
  totalProjects: number;
  fundedProjects: number;
  totalDostFunding: number;
  totalCounterpartFunding: number;
  totalProjectFunding: number;
  amountLiquidated: number;
  recordedUnexpendedBudget: number;
  unliquidatedBalance: number;
  liquidationRate: number;
  pendingLiquidations: number;
  overdueLiquidations: number;
  projectsWithoutLiquidationDueDate: number;
}

export interface ReportsImpactSummaryData {
  technologyProjects: number;
  technologiesDeployed: number;
  averageIncomeChange: number | null;
  incomeRecords: number;
  averageProductionChange: number | null;
  productionRecords: number;
  averageEmploymentChange: number | null;
  employmentRecords: number;
  gidaProjects: number;
  conflictAreaProjects: number;
  marginalizedProjects: number;
}

export interface ReportsBaselineData {
  generatedAt: string;
  provinceScope: string;
  projectUniverse: string;
  accountingBaseline: string;
  utilizationFormula: string;
  complianceRule: string;
  impactBaseline: string;
}

export interface ReportsComplianceData {
  semestralOnTime: number;
  liquidationOnTime: number;
}

export interface ReportsOverviewData {
  provinceData: ReportsProvinceData[];
  yearData: ReportsYearData[];
  beneficiaryData: ReportsBeneficiaryData;
  accountingSummary: ReportsAccountingSummaryData;
  impactSummary: ReportsImpactSummaryData;
  componentAnalytics: ReportsComponentAnalyticsData[];
  beneficiaryAnalytics: ReportsBeneficiaryAnalyticsData[];
  baseline: ReportsBaselineData;
  complianceData: ReportsComplianceData;
}

type CountValue = bigint | number | string | null | undefined;

interface ProvinceAggregateRow {
  province: string;
  count: CountValue;
  fundedProjects: CountValue;
  ongoingProjects: CountValue;
  dostFunding: CountValue;
  counterpartFunding: CountValue;
  totalFunding: CountValue;
  amountLiquidated: CountValue;
  beneficiaries: CountValue;
  compliantProjects: CountValue;
  pendingLiquidations: CountValue;
  overdueSemestralReports: CountValue;
  overdueLiquidations: CountValue;
  projectsWithoutLiquidationDueDate: CountValue;
}

interface YearAggregateRow {
  year: number;
  count: CountValue;
  funding: CountValue;
  liquidated: CountValue;
  beneficiaries: CountValue;
}

interface BeneficiaryTotalsRow {
  communities: CountValue;
  groups: CountValue;
  individuals: CountValue;
  fourPs: CountValue;
}

interface AccountingAggregateRow {
  totalProjects: CountValue;
  fundedProjects: CountValue;
  totalDostFunding: CountValue;
  totalCounterpartFunding: CountValue;
  totalProjectFunding: CountValue;
  amountLiquidated: CountValue;
  recordedUnexpendedBudget: CountValue;
  totalOngoing: CountValue;
  overdueSemestral: CountValue;
  overdueLiquidations: CountValue;
  pendingLiquidations: CountValue;
  projectsWithoutLiquidationDueDate: CountValue;
}

interface ImpactAggregateRow {
  technologyProjects: CountValue;
  technologiesDeployed: CountValue;
  averageIncomeChange: CountValue;
  incomeRecords: CountValue;
  averageProductionChange: CountValue;
  productionRecords: CountValue;
  averageEmploymentChange: CountValue;
  employmentRecords: CountValue;
  gidaProjects: CountValue;
  conflictAreaProjects: CountValue;
  marginalizedProjects: CountValue;
}

interface ComponentAggregateRow {
  key: string;
  province: string;
  projectCount: CountValue;
  communities: CountValue;
  groups: CountValue;
  beneficiaries: CountValue;
  fourPs: CountValue;
  dostFunding: CountValue;
  totalFunding: CountValue;
}

interface BeneficiaryAggregateRow {
  key: string;
  province: string;
  projectCount: CountValue;
  beneficiaries: CountValue;
  dostFunding: CountValue;
}

function toNumber(value: CountValue) {
  return Number(value || 0);
}

function getRate(numerator: number, denominator: number) {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : 0;
}

function averageOrNull(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : null;
}

export async function getReportsOverviewData(
  scopedProvince?: string | null,
): Promise<ReportsOverviewData> {
  const now = new Date();
  const cacheKey = reportCache.generateKey("reports-page", {
    province: scopedProvince || "all",
  });

  return reportCache.getOrSet(cacheKey, async () => {
    const provinceFilter = scopedProvince
      ? Prisma.sql`AND "province" = ${scopedProvince}`
      : Prisma.empty;
    const [
      provinceRows,
      yearRows,
      beneficiaryRows,
      accountingRows,
      impactRows,
      componentRows,
      beneficiaryAnalyticsRows,
    ] = await Promise.all([
      prisma.$queryRaw<ProvinceAggregateRow[]>(Prisma.sql`
        SELECT
          COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
          COUNT(*)::bigint AS "count",
          COUNT(*) FILTER (WHERE "dostFunding" > 0)::bigint AS "fundedProjects",
          COUNT(*) FILTER (WHERE "status" = 'ONGOING')::bigint AS "ongoingProjects",
          COALESCE(SUM("dostFunding"), 0)::double precision AS "dostFunding",
          COALESCE(SUM(COALESCE("counterpartFunding", 0) + COALESCE("secondaryFunding", 0)), 0)::double precision AS "counterpartFunding",
          COALESCE(SUM("totalFunding"), 0)::double precision AS "totalFunding",
          COALESCE(SUM("amountLiquidated"), 0)::double precision AS "amountLiquidated",
          COALESCE(SUM("noOfIndividualBeneficiaries"), 0)::double precision AS "beneficiaries",
          COUNT(*) FILTER (
            WHERE "status" = 'ONGOING'
              AND NOT ("semestralDeadline" IS NOT NULL AND "semestralDeadline" < ${now})
              AND (
                "liquidationDueDate" IS NULL
                OR "liquidationDueDate" >= ${now}
                OR "liquidationStatus" NOT IN ('FOR_LIQUIDATION', 'UNLIQUIDATED')
              )
          )::bigint AS "compliantProjects",
          COUNT(*) FILTER (WHERE "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED'))::bigint AS "pendingLiquidations",
          COUNT(*) FILTER (
            WHERE "status" = 'ONGOING'
              AND "semestralDeadline" IS NOT NULL
              AND "semestralDeadline" < ${now}
          )::bigint AS "overdueSemestralReports",
          COUNT(*) FILTER (
            WHERE "liquidationDueDate" IS NOT NULL
              AND "liquidationDueDate" < ${now}
              AND "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED')
          )::bigint AS "overdueLiquidations",
          COUNT(*) FILTER (
            WHERE "dostFunding" > 0
              AND "liquidationDueDate" IS NULL
              AND "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED')
          )::bigint AS "projectsWithoutLiquidationDueDate"
        FROM "Project"
        WHERE "deleted" = false ${provinceFilter}
        GROUP BY COALESCE(NULLIF("province", ''), 'UNKNOWN')
        ORDER BY COALESCE(NULLIF("province", ''), 'UNKNOWN') ASC
      `),
      prisma.$queryRaw<YearAggregateRow[]>(Prisma.sql`
        SELECT
          "year",
          COUNT(*)::bigint AS "count",
          COALESCE(SUM("dostFunding"), 0)::double precision AS "funding",
          COALESCE(SUM("amountLiquidated"), 0)::double precision AS "liquidated",
          COALESCE(SUM("noOfIndividualBeneficiaries"), 0)::double precision AS "beneficiaries"
        FROM "Project"
        WHERE "deleted" = false ${provinceFilter}
        GROUP BY "year"
        ORDER BY "year" ASC
      `),
      prisma.$queryRaw<BeneficiaryTotalsRow[]>(Prisma.sql`
        SELECT
          COALESCE(SUM("noOfCommunities"), 0)::double precision AS "communities",
          COALESCE(SUM("noOfGroupBeneficiaries"), 0)::double precision AS "groups",
          COALESCE(SUM("noOfIndividualBeneficiaries"), 0)::double precision AS "individuals",
          COALESCE(SUM("noOf4PsBeneficiaries"), 0)::double precision AS "fourPs"
        FROM "Project"
        WHERE "deleted" = false ${provinceFilter}
      `),
      prisma.$queryRaw<AccountingAggregateRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS "totalProjects",
          COUNT(*) FILTER (WHERE "dostFunding" > 0)::bigint AS "fundedProjects",
          COALESCE(SUM("dostFunding"), 0)::double precision AS "totalDostFunding",
          COALESCE(SUM(COALESCE("counterpartFunding", 0) + COALESCE("secondaryFunding", 0)), 0)::double precision AS "totalCounterpartFunding",
          COALESCE(SUM("totalFunding"), 0)::double precision AS "totalProjectFunding",
          COALESCE(SUM("amountLiquidated"), 0)::double precision AS "amountLiquidated",
          COALESCE(SUM("unexpendedBudget"), 0)::double precision AS "recordedUnexpendedBudget",
          COUNT(*) FILTER (WHERE "status" = 'ONGOING')::bigint AS "totalOngoing",
          COUNT(*) FILTER (
            WHERE "status" = 'ONGOING'
              AND "semestralDeadline" IS NOT NULL
              AND "semestralDeadline" < ${now}
          )::bigint AS "overdueSemestral",
          COUNT(*) FILTER (
            WHERE "liquidationDueDate" IS NOT NULL
              AND "liquidationDueDate" < ${now}
              AND "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED')
          )::bigint AS "overdueLiquidations",
          COUNT(*) FILTER (WHERE "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED'))::bigint AS "pendingLiquidations",
          COUNT(*) FILTER (
            WHERE "dostFunding" > 0
              AND "liquidationDueDate" IS NULL
              AND "liquidationStatus" IN ('FOR_LIQUIDATION', 'UNLIQUIDATED')
          )::bigint AS "projectsWithoutLiquidationDueDate"
        FROM "Project"
        WHERE "deleted" = false ${provinceFilter}
      `),
      prisma.$queryRaw<ImpactAggregateRow[]>(Prisma.sql`
        WITH project_metrics AS (
          SELECT
            GREATEST(
              COALESCE("noOfTechnologiesDeployed", 0),
              CASE
                WHEN btrim(COALESCE("technologyDeployed", '')) IN ('', '[]') THEN 0
                WHEN btrim(COALESCE("technologyDeployed", '')) LIKE '[%' THEN
                  1 + length(COALESCE("technologyDeployed", '')) - length(replace(COALESCE("technologyDeployed", ''), ',', ''))
                ELSE 0
              END
            ) AS "technologyCount",
            "incomeChangePercent",
            "productionChangePercent",
            "employmentChangePercent",
            "isGIDA",
            "isConflictArea",
            "isMarginalizedCommunity"
          FROM "Project"
          WHERE "deleted" = false ${provinceFilter}
        )
        SELECT
          COUNT(*) FILTER (WHERE "technologyCount" > 0)::bigint AS "technologyProjects",
          COALESCE(SUM("technologyCount"), 0)::double precision AS "technologiesDeployed",
          AVG("incomeChangePercent")::double precision AS "averageIncomeChange",
          COUNT("incomeChangePercent")::bigint AS "incomeRecords",
          AVG("productionChangePercent")::double precision AS "averageProductionChange",
          COUNT("productionChangePercent")::bigint AS "productionRecords",
          AVG("employmentChangePercent")::double precision AS "averageEmploymentChange",
          COUNT("employmentChangePercent")::bigint AS "employmentRecords",
          COUNT(*) FILTER (WHERE "isGIDA")::bigint AS "gidaProjects",
          COUNT(*) FILTER (WHERE "isConflictArea")::bigint AS "conflictAreaProjects",
          COUNT(*) FILTER (WHERE "isMarginalizedCommunity")::bigint AS "marginalizedProjects"
        FROM project_metrics
      `),
      prisma.$queryRaw<ComponentAggregateRow[]>(Prisma.sql`
        WITH component_projects AS (
          SELECT 'cestHealth' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "noOfCommunities", "noOfGroupBeneficiaries", "noOfIndividualBeneficiaries",
            "noOf4PsBeneficiaries", "dostFunding", "totalFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND "cestHealth" = true
          UNION ALL
          SELECT 'cestEconomic' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "noOfCommunities", "noOfGroupBeneficiaries", "noOfIndividualBeneficiaries",
            "noOf4PsBeneficiaries", "dostFunding", "totalFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND "cestEconomic" = true
          UNION ALL
          SELECT 'cestDrrm' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "noOfCommunities", "noOfGroupBeneficiaries", "noOfIndividualBeneficiaries",
            "noOf4PsBeneficiaries", "dostFunding", "totalFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND "cestDrrm" = true
          UNION ALL
          SELECT 'cestEnvironmental' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "noOfCommunities", "noOfGroupBeneficiaries", "noOfIndividualBeneficiaries",
            "noOf4PsBeneficiaries", "dostFunding", "totalFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND "cestEnvironmental" = true
          UNION ALL
          SELECT 'cestHrd' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "noOfCommunities", "noOfGroupBeneficiaries", "noOfIndividualBeneficiaries",
            "noOf4PsBeneficiaries", "dostFunding", "totalFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND "cestHrd" = true
        )
        SELECT
          "key",
          "province",
          COUNT(*)::bigint AS "projectCount",
          COALESCE(SUM("noOfCommunities"), 0)::double precision AS "communities",
          COALESCE(SUM("noOfGroupBeneficiaries"), 0)::double precision AS "groups",
          COALESCE(SUM("noOfIndividualBeneficiaries"), 0)::double precision AS "beneficiaries",
          COALESCE(SUM("noOf4PsBeneficiaries"), 0)::double precision AS "fourPs",
          COALESCE(SUM("dostFunding"), 0)::double precision AS "dostFunding",
          COALESCE(SUM("totalFunding"), 0)::double precision AS "totalFunding"
        FROM component_projects
        GROUP BY "key", "province"
      `),
      prisma.$queryRaw<BeneficiaryAggregateRow[]>(Prisma.sql`
        WITH beneficiary_projects AS (
          SELECT 'communities' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "noOfCommunities" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("noOfCommunities", 0) > 0
          UNION ALL
          SELECT 'groups' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "noOfGroupBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("noOfGroupBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'individuals' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "noOfIndividualBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("noOfIndividualBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'fourPs' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "noOf4PsBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("noOf4PsBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'pwd' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "pwdBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("pwdBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'seniorCitizens' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "seniorCitizenBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("seniorCitizenBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'farmers' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "farmerBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("farmerBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'fisherfolk' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "fisherfolkBeneficiaries" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("fisherfolkBeneficiaries", 0) > 0
          UNION ALL
          SELECT 'pdl' AS "key", COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province", "personsDeprivedOfLiberty" AS "beneficiaries", "dostFunding"
          FROM "Project" WHERE "deleted" = false ${provinceFilter} AND COALESCE("personsDeprivedOfLiberty", 0) > 0
        )
        SELECT
          "key",
          "province",
          COUNT(*)::bigint AS "projectCount",
          COALESCE(SUM("beneficiaries"), 0)::double precision AS "beneficiaries",
          COALESCE(SUM("dostFunding"), 0)::double precision AS "dostFunding"
        FROM beneficiary_projects
        GROUP BY "key", "province"
      `),
    ]);

    const componentAnalytics =
      CEST_ENTRY_POINT_FILTERS.map<ReportsComponentAnalyticsData>(
        (component) => ({
          key: component.value,
          label: component.label,
          projectFilter: component.value,
          projectCount: 0,
          communities: 0,
          groups: 0,
          beneficiaries: 0,
          fourPs: 0,
          dostFunding: 0,
          totalFunding: 0,
          provinceBreakdown: {},
        }),
      );
    const componentByKey = new Map(
      componentAnalytics.map((item) => [item.key, item]),
    );
    for (const row of componentRows) {
      const component = componentByKey.get(row.key);
      if (!component) continue;

      const projectCount = toNumber(row.projectCount);
      const communities = toNumber(row.communities);
      const groups = toNumber(row.groups);
      const beneficiaries = toNumber(row.beneficiaries);
      const fourPs = toNumber(row.fourPs);
      const dostFunding = toNumber(row.dostFunding);
      const totalFunding = toNumber(row.totalFunding);

      component.projectCount += projectCount;
      component.communities += communities;
      component.groups += groups;
      component.beneficiaries += beneficiaries;
      component.fourPs += fourPs;
      component.dostFunding += dostFunding;
      component.totalFunding += totalFunding;
      component.provinceBreakdown[row.province] = {
        projectCount,
        communities,
        groups,
        beneficiaries,
        fourPs,
        dostFunding,
        totalFunding,
      };
    }

    const beneficiaryAnalytics =
      BENEFICIARY_TYPE_FILTERS.map<ReportsBeneficiaryAnalyticsData>(
        (beneficiaryType) => ({
          key: beneficiaryType.value,
          label: beneficiaryType.label,
          projectFilter: beneficiaryType.value,
          projectCount: 0,
          beneficiaries: 0,
          dostFunding: 0,
          provinceBreakdown: {},
        }),
      );
    const beneficiaryByKey = new Map(
      beneficiaryAnalytics.map((item) => [item.key, item]),
    );
    for (const row of beneficiaryAnalyticsRows) {
      const beneficiary = beneficiaryByKey.get(row.key);
      if (!beneficiary) continue;

      const projectCount = toNumber(row.projectCount);
      const beneficiaries = toNumber(row.beneficiaries);
      const dostFunding = toNumber(row.dostFunding);

      beneficiary.projectCount += projectCount;
      beneficiary.beneficiaries += beneficiaries;
      beneficiary.dostFunding += dostFunding;
      beneficiary.provinceBreakdown[row.province] = {
        projectCount,
        beneficiaries,
        dostFunding,
      };
    }

    const beneficiaryTotals = beneficiaryRows[0];
    const beneficiaryData: ReportsBeneficiaryData = {
      communities: toNumber(beneficiaryTotals?.communities),
      groups: toNumber(beneficiaryTotals?.groups),
      individuals: toNumber(beneficiaryTotals?.individuals),
      fourPs: toNumber(beneficiaryTotals?.fourPs),
    };
    const accountingTotals = accountingRows[0];
    const impactTotals = impactRows[0];

    const provinceData = provinceRows
      .map((row) => {
        const count = toNumber(row.count);
        const fundedProjects = toNumber(row.fundedProjects);
        const ongoingProjects = toNumber(row.ongoingProjects);
        const dostFunding = toNumber(row.dostFunding);
        const counterpartFunding = toNumber(row.counterpartFunding);
        const totalFunding = toNumber(row.totalFunding);
        const amountLiquidated = toNumber(row.amountLiquidated);
        const compliantProjects = toNumber(row.compliantProjects);
        const unliquidatedBalance = Math.max(0, dostFunding - amountLiquidated);
        return {
          province: row.province,
          count,
          fundedProjects,
          ongoingProjects,
          dostFunding,
          counterpartFunding,
          totalFunding,
          amountLiquidated,
          unliquidatedBalance,
          beneficiaries: toNumber(row.beneficiaries),
          utilizationRate: getRate(amountLiquidated, dostFunding),
          liquidationRate: getRate(amountLiquidated, dostFunding),
          pendingLiquidations: toNumber(row.pendingLiquidations),
          overdueSemestralReports: toNumber(row.overdueSemestralReports),
          overdueLiquidations: toNumber(row.overdueLiquidations),
          projectsWithoutLiquidationDueDate: toNumber(
            row.projectsWithoutLiquidationDueDate,
          ),
          complianceRate: getRate(compliantProjects, ongoingProjects),
        };
      })
      .sort((a, b) => a.province.localeCompare(b.province));
    const yearData = yearRows
      .map((row) => ({
        year: row.year,
        count: toNumber(row.count),
        funding: toNumber(row.funding),
        liquidated: toNumber(row.liquidated),
        unliquidatedBalance: Math.max(
          0,
          toNumber(row.funding) - toNumber(row.liquidated),
        ),
        beneficiaries: toNumber(row.beneficiaries),
      }))
      .sort((a, b) => a.year - b.year);
    const totalDostFunding = toNumber(accountingTotals?.totalDostFunding);
    const amountLiquidated = toNumber(accountingTotals?.amountLiquidated);
    const totalUnliquidatedBalance = Math.max(
      0,
      totalDostFunding - amountLiquidated,
    );
    const totalOngoing = toNumber(accountingTotals?.totalOngoing);
    const overdueSemestral = toNumber(accountingTotals?.overdueSemestral);
    const overdueLiquidations = toNumber(accountingTotals?.overdueLiquidations);
    const incomeRecords = toNumber(impactTotals?.incomeRecords);
    const productionRecords = toNumber(impactTotals?.productionRecords);
    const employmentRecords = toNumber(impactTotals?.employmentRecords);

    return {
      provinceData,
      yearData,
      beneficiaryData,
      accountingSummary: {
        totalProjects: toNumber(accountingTotals?.totalProjects),
        fundedProjects: toNumber(accountingTotals?.fundedProjects),
        totalDostFunding,
        totalCounterpartFunding: toNumber(
          accountingTotals?.totalCounterpartFunding,
        ),
        totalProjectFunding: toNumber(accountingTotals?.totalProjectFunding),
        amountLiquidated,
        recordedUnexpendedBudget: toNumber(
          accountingTotals?.recordedUnexpendedBudget,
        ),
        unliquidatedBalance: totalUnliquidatedBalance,
        liquidationRate: getRate(amountLiquidated, totalDostFunding),
        pendingLiquidations: toNumber(accountingTotals?.pendingLiquidations),
        overdueLiquidations,
        projectsWithoutLiquidationDueDate: toNumber(
          accountingTotals?.projectsWithoutLiquidationDueDate,
        ),
      },
      impactSummary: {
        technologyProjects: toNumber(impactTotals?.technologyProjects),
        technologiesDeployed: toNumber(impactTotals?.technologiesDeployed),
        averageIncomeChange:
          incomeRecords > 0
            ? averageOrNull(toNumber(impactTotals?.averageIncomeChange))
            : null,
        incomeRecords,
        averageProductionChange:
          productionRecords > 0
            ? averageOrNull(toNumber(impactTotals?.averageProductionChange))
            : null,
        productionRecords,
        averageEmploymentChange:
          employmentRecords > 0
            ? averageOrNull(toNumber(impactTotals?.averageEmploymentChange))
            : null,
        employmentRecords,
        gidaProjects: toNumber(impactTotals?.gidaProjects),
        conflictAreaProjects: toNumber(impactTotals?.conflictAreaProjects),
        marginalizedProjects: toNumber(impactTotals?.marginalizedProjects),
      },
      componentAnalytics,
      beneficiaryAnalytics,
      baseline: {
        generatedAt: now.toISOString(),
        provinceScope:
          scopedProvince || "All provinces visible to the signed-in user",
        projectUniverse:
          "All non-deleted project records in the portal, filtered by the user's RBAC/province scope.",
        accountingBaseline:
          "DOST funding, counterpart funding, amount liquidated, and unexpended budget are read directly from project records.",
        utilizationFormula:
          "Liquidation/utilization rate = amount liquidated divided by DOST funding.",
        complianceRule:
          "On-time compliance counts ongoing projects without overdue semestral reports or overdue pending liquidation.",
        impactBaseline:
          "S&T impact uses recorded CEST components, beneficiary counts, technologies deployed, and income/production/employment change fields.",
      },
      complianceData: {
        semestralOnTime: getRate(totalOngoing - overdueSemestral, totalOngoing),
        liquidationOnTime: getRate(
          totalOngoing - overdueLiquidations,
          totalOngoing,
        ),
      },
    };
  });
}
