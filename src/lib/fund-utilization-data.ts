import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { provinceLabels } from "@/lib/types";
import { buildYearOptions } from "@/lib/year-options";
import { Prisma } from "@prisma/client";

export interface FundUtilizationListItem {
  id: string;
  province: string;
  year: number;
  fundSource: string;
  projectTitle?: string | null;
  implementingOffice?: string | null;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActualPS: number;
  totalActualMOOE: number;
  totalActualCO: number;
  utilizationRate: number;
  status: string;
  remarks?: string | null;
  preparedByName?: string | null;
  approvedByName?: string | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    expenditures: number;
    components: number;
  };
}

export interface FundUtilizationPaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface FundUtilizationStatsData {
  totalRecords: number;
  totalAllotment: number;
  totalActual: number;
  totalBalance: number;
  avgUtilization: number;
  totalPS: number;
  totalMOOE: number;
  totalCO: number;
}

export interface FundUtilizationProvinceSummaryRow {
  province: string;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActual: number;
  totalBalance: number;
  utilizationRate: number;
}

export interface FundUtilizationSummaryExportItem {
  province: string;
  provinceLabel: string;
  year: number;
  fundSource: string;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActualPS: number;
  totalActualMOOE: number;
  totalActualCO: number;
  totalActual: number;
  utilizationRate: number;
  status: string;
}

export interface FundUtilizationSummaryExportStats {
  totalRecords: number;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActual: number;
  avgUtilization: number;
  weightedUtilization: number;
}

export interface FundUtilizationExpenditureExportRow {
  description: string;
  type: string;
  category: string;
  sortOrder: number;
  totalAllotment: number;
  plannedJan: number;
  plannedFeb: number;
  plannedMar: number;
  plannedQ1: number;
  plannedApr: number;
  plannedMay: number;
  plannedJun: number;
  plannedQ2: number;
  plannedJul: number;
  plannedAug: number;
  plannedSep: number;
  plannedQ3: number;
  plannedOct: number;
  plannedNov: number;
  plannedDec: number;
  plannedQ4: number;
  plannedTotal: number;
}

export interface FundUtilizationExpenditureTotals {
  totalAllotment: number;
  plannedJan: number;
  plannedFeb: number;
  plannedMar: number;
  plannedQ1: number;
  plannedApr: number;
  plannedMay: number;
  plannedJun: number;
  plannedQ2: number;
  plannedJul: number;
  plannedAug: number;
  plannedSep: number;
  plannedQ3: number;
  plannedOct: number;
  plannedNov: number;
  plannedDec: number;
  plannedQ4: number;
  plannedTotal: number;
}

export interface FundUtilizationDetailExportData {
  id: string;
  province: string;
  provinceLabel: string;
  year: number;
  fundSource: string;
  implementingOffice?: string | null;
  projectTitle?: string | null;
  preparedByName?: string | null;
  approvedByName?: string | null;
  totalAllotment: number;
  psExpenditures: FundUtilizationExpenditureExportRow[];
  mooeExpenditures: FundUtilizationExpenditureExportRow[];
  coExpenditures: FundUtilizationExpenditureExportRow[];
  communityBasedExpenditures: FundUtilizationExpenditureExportRow[];
  psTotals: FundUtilizationExpenditureTotals;
  mooeTotals: FundUtilizationExpenditureTotals;
  coTotals: FundUtilizationExpenditureTotals;
  communityBasedTotals: FundUtilizationExpenditureTotals;
  grandTotals: FundUtilizationExpenditureTotals;
}

const FUND_UTILIZATION_TTL = 60 * 1000;
const FUND_UTILIZATION_OPTIONS_TTL = 5 * 60 * 1000;
const FUND_UTILIZATION_TOTAL_FIELDS = [
  "totalAllotment",
  "plannedJan",
  "plannedFeb",
  "plannedMar",
  "plannedQ1",
  "plannedApr",
  "plannedMay",
  "plannedJun",
  "plannedQ2",
  "plannedJul",
  "plannedAug",
  "plannedSep",
  "plannedQ3",
  "plannedOct",
  "plannedNov",
  "plannedDec",
  "plannedQ4",
  "plannedTotal",
] as const;

function getMatchingFundUtilizationProvinces(search: string) {
  const query = search.trim().toLowerCase();
  if (!query) return [];

  return Object.entries(provinceLabels)
    .filter(([province, label]) => {
      return [province, province.replace(/_/g, " "), label].some((value) =>
        value.toLowerCase().includes(query),
      );
    })
    .map(([province]) => province);
}

function serializeFundUtilizationItem(
  item: Omit<FundUtilizationListItem, "createdAt" | "updatedAt"> & {
    createdAt: Date;
    updatedAt: Date;
  },
): FundUtilizationListItem {
  return {
    ...item,
    totalAllotment: Number(item.totalAllotment),
    totalPlannedPS: Number(item.totalPlannedPS),
    totalPlannedMOOE: Number(item.totalPlannedMOOE),
    totalPlannedCO: Number(item.totalPlannedCO),
    totalActualPS: Number(item.totalActualPS),
    totalActualMOOE: Number(item.totalActualMOOE),
    totalActualCO: Number(item.totalActualCO),
    utilizationRate: Number(item.utilizationRate),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function serializeFundUtilizationSummaryExportItem(item: {
  province: string;
  year: number;
  fundSource: string;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActualPS: number;
  totalActualMOOE: number;
  totalActualCO: number;
  utilizationRate: number;
  status: string;
}): FundUtilizationSummaryExportItem {
  return {
    province: item.province,
    provinceLabel: provinceLabels[item.province] || item.province,
    year: item.year,
    fundSource: item.fundSource,
    totalAllotment: Number(item.totalAllotment),
    totalPlannedPS: Number(item.totalPlannedPS),
    totalPlannedMOOE: Number(item.totalPlannedMOOE),
    totalPlannedCO: Number(item.totalPlannedCO),
    totalActualPS: Number(item.totalActualPS),
    totalActualMOOE: Number(item.totalActualMOOE),
    totalActualCO: Number(item.totalActualCO),
    totalActual:
      Number(item.totalActualPS) +
      Number(item.totalActualMOOE) +
      Number(item.totalActualCO),
    utilizationRate: Number(item.utilizationRate),
    status: item.status,
  };
}

function createEmptyFundUtilizationTotals(): FundUtilizationExpenditureTotals {
  return {
    totalAllotment: 0,
    plannedJan: 0,
    plannedFeb: 0,
    plannedMar: 0,
    plannedQ1: 0,
    plannedApr: 0,
    plannedMay: 0,
    plannedJun: 0,
    plannedQ2: 0,
    plannedJul: 0,
    plannedAug: 0,
    plannedSep: 0,
    plannedQ3: 0,
    plannedOct: 0,
    plannedNov: 0,
    plannedDec: 0,
    plannedQ4: 0,
    plannedTotal: 0,
  };
}

function serializeFundUtilizationExpenditure(item: {
  description: string;
  type: string;
  category: string;
  sortOrder: number;
  totalAllotment: number;
  plannedJan: number;
  plannedFeb: number;
  plannedMar: number;
  plannedQ1: number;
  plannedApr: number;
  plannedMay: number;
  plannedJun: number;
  plannedQ2: number;
  plannedJul: number;
  plannedAug: number;
  plannedSep: number;
  plannedQ3: number;
  plannedOct: number;
  plannedNov: number;
  plannedDec: number;
  plannedQ4: number;
  plannedTotal: number;
}): FundUtilizationExpenditureExportRow {
  return {
    description: item.description,
    type: item.type,
    category: item.category,
    sortOrder: item.sortOrder,
    totalAllotment: Number(item.totalAllotment),
    plannedJan: Number(item.plannedJan),
    plannedFeb: Number(item.plannedFeb),
    plannedMar: Number(item.plannedMar),
    plannedQ1: Number(item.plannedQ1),
    plannedApr: Number(item.plannedApr),
    plannedMay: Number(item.plannedMay),
    plannedJun: Number(item.plannedJun),
    plannedQ2: Number(item.plannedQ2),
    plannedJul: Number(item.plannedJul),
    plannedAug: Number(item.plannedAug),
    plannedSep: Number(item.plannedSep),
    plannedQ3: Number(item.plannedQ3),
    plannedOct: Number(item.plannedOct),
    plannedNov: Number(item.plannedNov),
    plannedDec: Number(item.plannedDec),
    plannedQ4: Number(item.plannedQ4),
    plannedTotal: Number(item.plannedTotal),
  };
}

function sumFundUtilizationExpenditures(
  items: FundUtilizationExpenditureExportRow[],
): FundUtilizationExpenditureTotals {
  return items.reduce<FundUtilizationExpenditureTotals>((totals, item) => {
    for (const field of FUND_UTILIZATION_TOTAL_FIELDS) {
      totals[field] += item[field];
    }
    return totals;
  }, createEmptyFundUtilizationTotals());
}

function isCommunityBasedFundUtilizationExpenditure(
  item: Pick<
    FundUtilizationExpenditureExportRow,
    "type" | "description" | "category"
  >,
) {
  const category = item.category.toUpperCase();
  const description = item.description.toLowerCase();

  return (
    item.type === "MOOE" &&
    (category === "EQUIPMENT_LGU" ||
      description.includes("community-based") ||
      description.includes("community based") ||
      description.includes("component"))
  );
}

function buildFundUtilizationWhere({
  scopedProvince,
  province,
  year,
  search,
}: {
  scopedProvince?: string | null;
  province?: string | null;
  year?: number | null;
  search?: string | null;
}): Prisma.FundUtilizationWhereInput {
  const filters: Prisma.FundUtilizationWhereInput[] = [];
  const effectiveProvince = scopedProvince || province || null;
  const trimmedSearch = search?.trim() || "";

  if (effectiveProvince) {
    filters.push({ province: effectiveProvince });
  }

  if (typeof year === "number" && !Number.isNaN(year)) {
    filters.push({ year });
  }

  if (trimmedSearch) {
    const matchingProvinces =
      getMatchingFundUtilizationProvinces(trimmedSearch);
    const orFilters: Prisma.FundUtilizationWhereInput[] = [
      { projectTitle: { contains: trimmedSearch, mode: "insensitive" } },
      { implementingOffice: { contains: trimmedSearch, mode: "insensitive" } },
      { fundSource: { contains: trimmedSearch, mode: "insensitive" } },
    ];

    if (matchingProvinces.length > 0) {
      orFilters.push({ province: { in: matchingProvinces } });
    }

    filters.push({ OR: orFilters });
  }

  if (filters.length === 0) return {};
  return filters.length === 1 ? filters[0] : { AND: filters };
}

export async function getFundUtilizationOverviewData({
  scopedProvince,
  province,
  year,
  search,
  page = 1,
  limit = 25,
}: {
  scopedProvince?: string | null;
  province?: string | null;
  year?: number | null;
  search?: string | null;
  page?: number;
  limit?: number;
}) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const effectiveProvince = scopedProvince || province || null;
  const trimmedSearch = search?.trim() || "";
  const where = buildFundUtilizationWhere({
    scopedProvince,
    province,
    year,
    search: trimmedSearch,
  });

  const [pageData, overviewData, options] = await Promise.all([
    dbCache.get(
      `fundUtilization:page:${JSON.stringify({
        scopedProvince: scopedProvince || null,
        province: effectiveProvince,
        year: year ?? null,
        search: trimmedSearch || null,
        page: safePage,
        limit: safeLimit,
      })}`,
      async () => {
        const [items, total] = await Promise.all([
          prisma.fundUtilization.findMany({
            where,
            include: {
              _count: {
                select: {
                  expenditures: true,
                  components: true,
                },
              },
            },
            orderBy: [
              { year: "desc" },
              { province: "asc" },
              { updatedAt: "desc" },
            ],
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
          }),
          prisma.fundUtilization.count({ where }),
        ]);

        return {
          items: items.map((item) => serializeFundUtilizationItem(item as any)),
          pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
            hasNext: safePage * safeLimit < total,
            hasPrev: safePage > 1,
          } satisfies FundUtilizationPaginationData,
        };
      },
      FUND_UTILIZATION_TTL,
    ),
    dbCache.get(
      `fundUtilization:overview:${JSON.stringify({
        scopedProvince: scopedProvince || null,
        province: effectiveProvince,
        year: year ?? null,
        search: trimmedSearch || null,
      })}`,
      async () => {
        const [aggregate, provinceGroups] = await Promise.all([
          prisma.fundUtilization.aggregate({
            where,
            _sum: {
              totalAllotment: true,
              totalActualPS: true,
              totalActualMOOE: true,
              totalActualCO: true,
              totalPlannedPS: true,
              totalPlannedMOOE: true,
              totalPlannedCO: true,
            },
            _avg: {
              utilizationRate: true,
            },
            _count: {
              _all: true,
            },
          }),
          prisma.fundUtilization.groupBy({
            by: ["province"],
            where,
            _sum: {
              totalAllotment: true,
              totalPlannedPS: true,
              totalPlannedMOOE: true,
              totalPlannedCO: true,
              totalActualPS: true,
              totalActualMOOE: true,
              totalActualCO: true,
            },
            _avg: {
              utilizationRate: true,
            },
          }),
        ]);

        const provinceSummary = provinceGroups
          .map((row) => {
            const totalAllotment = Number(row._sum.totalAllotment || 0);
            const totalActual =
              Number(row._sum.totalActualPS || 0) +
              Number(row._sum.totalActualMOOE || 0) +
              Number(row._sum.totalActualCO || 0);
            return {
              province: row.province,
              totalAllotment,
              totalPlannedPS: Number(row._sum.totalPlannedPS || 0),
              totalPlannedMOOE: Number(row._sum.totalPlannedMOOE || 0),
              totalPlannedCO: Number(row._sum.totalPlannedCO || 0),
              totalActual,
              totalBalance: totalAllotment - totalActual,
              utilizationRate:
                totalAllotment > 0 ? (totalActual / totalAllotment) * 100 : 0,
            };
          })
          .sort((a, b) =>
            (provinceLabels[a.province] || a.province).localeCompare(
              provinceLabels[b.province] || b.province,
            ),
          );

        const totalAllotment = Number(aggregate._sum.totalAllotment || 0);
        const totalActual =
          Number(aggregate._sum.totalActualPS || 0) +
          Number(aggregate._sum.totalActualMOOE || 0) +
          Number(aggregate._sum.totalActualCO || 0);

        return {
          stats: {
            totalRecords: aggregate._count._all,
            totalAllotment,
            totalActual,
            totalBalance: totalAllotment - totalActual,
            avgUtilization:
              totalAllotment > 0 ? (totalActual / totalAllotment) * 100 : 0,
            totalPS: Number(aggregate._sum.totalPlannedPS || 0),
            totalMOOE: Number(aggregate._sum.totalPlannedMOOE || 0),
            totalCO: Number(aggregate._sum.totalPlannedCO || 0),
          } satisfies FundUtilizationStatsData,
          provinceSummary,
        };
      },
      FUND_UTILIZATION_TTL,
    ),
    dbCache.get(
      `fundUtilization:options:${scopedProvince || "all"}`,
      async () => {
        const rows = await prisma.fundUtilization.findMany({
          where: scopedProvince ? { province: scopedProvince } : undefined,
          select: {
            province: true,
            year: true,
          },
        });

        const availableProvinces = Array.from(
          new Set([
            ...Object.keys(provinceLabels),
            ...rows.map((row) => row.province),
            ...(scopedProvince ? [scopedProvince] : []),
          ]),
        ).sort((a, b) =>
          (provinceLabels[a] || a).localeCompare(provinceLabels[b] || b),
        );

        return {
          availableProvinces,
          yearOptions: buildYearOptions(rows.map((row) => row.year)),
        };
      },
      FUND_UTILIZATION_OPTIONS_TTL,
    ),
  ]);

  return {
    items: pageData.items,
    pagination: pageData.pagination,
    stats: overviewData.stats,
    provinceSummary: overviewData.provinceSummary,
    availableProvinces: options.availableProvinces,
    yearOptions: options.yearOptions,
  };
}

export async function getFundUtilizationSummaryExportData({
  scopedProvince,
  province,
  year,
  search,
}: {
  scopedProvince?: string | null;
  province?: string | null;
  year?: number | null;
  search?: string | null;
}) {
  const where = buildFundUtilizationWhere({
    scopedProvince,
    province,
    year,
    search,
  });
  const effectiveProvince = scopedProvince || province || null;
  const trimmedSearch = search?.trim() || "";

  const items = await dbCache.get(
    `fundUtilization:export:summary:${JSON.stringify({
      scopedProvince: scopedProvince || null,
      province: effectiveProvince,
      year: year ?? null,
      search: trimmedSearch || null,
    })}`,
    async () => {
      const rows = await prisma.fundUtilization.findMany({
        where,
        select: {
          province: true,
          year: true,
          fundSource: true,
          totalAllotment: true,
          totalPlannedPS: true,
          totalPlannedMOOE: true,
          totalPlannedCO: true,
          totalActualPS: true,
          totalActualMOOE: true,
          totalActualCO: true,
          utilizationRate: true,
          status: true,
        },
        orderBy: [
          { province: "asc" },
          { fundSource: "asc" },
          { updatedAt: "desc" },
        ],
      });

      return rows.map(serializeFundUtilizationSummaryExportItem);
    },
    FUND_UTILIZATION_TTL,
  );

  const stats = items.reduce<FundUtilizationSummaryExportStats>(
    (totals, item) => {
      totals.totalRecords += 1;
      totals.totalAllotment += item.totalAllotment;
      totals.totalPlannedPS += item.totalPlannedPS;
      totals.totalPlannedMOOE += item.totalPlannedMOOE;
      totals.totalPlannedCO += item.totalPlannedCO;
      totals.totalActual += item.totalActual;
      totals.avgUtilization += item.utilizationRate;
      return totals;
    },
    {
      totalRecords: 0,
      totalAllotment: 0,
      totalPlannedPS: 0,
      totalPlannedMOOE: 0,
      totalPlannedCO: 0,
      totalActual: 0,
      avgUtilization: 0,
      weightedUtilization: 0,
    },
  );

  if (stats.totalRecords > 0) {
    stats.avgUtilization /= stats.totalRecords;
  }
  if (stats.totalAllotment > 0) {
    stats.weightedUtilization =
      (stats.totalActual / stats.totalAllotment) * 100;
  }

  return {
    items,
    stats,
  };
}

export async function getFundUtilizationDetailExportData(id: string) {
  return dbCache.get(
    `fundUtilization:export:detail:v3:${id}`,
    async () => {
      const item = await prisma.fundUtilization.findUnique({
        where: { id },
        select: {
          id: true,
          province: true,
          year: true,
          fundSource: true,
          implementingOffice: true,
          projectTitle: true,
          preparedByName: true,
          approvedByName: true,
          totalAllotment: true,
          expenditures: {
            select: {
              description: true,
              type: true,
              category: true,
              sortOrder: true,
              totalAllotment: true,
              plannedJan: true,
              plannedFeb: true,
              plannedMar: true,
              plannedQ1: true,
              plannedApr: true,
              plannedMay: true,
              plannedJun: true,
              plannedQ2: true,
              plannedJul: true,
              plannedAug: true,
              plannedSep: true,
              plannedQ3: true,
              plannedOct: true,
              plannedNov: true,
              plannedDec: true,
              plannedQ4: true,
              plannedTotal: true,
            },
            orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
          },
        },
      });

      if (!item) {
        return null;
      }

      const expenditures = item.expenditures.map(
        serializeFundUtilizationExpenditure,
      );
      const psExpenditures = expenditures.filter((row) => row.type === "PS");
      const communityBasedExpenditures = expenditures.filter(
        isCommunityBasedFundUtilizationExpenditure,
      );
      const mooeExpenditures = expenditures.filter(
        (row) =>
          row.type === "MOOE" &&
          !isCommunityBasedFundUtilizationExpenditure(row),
      );
      const coExpenditures = expenditures.filter((row) => row.type === "CO");
      const psTotals = sumFundUtilizationExpenditures(psExpenditures);
      const mooeTotals = sumFundUtilizationExpenditures(mooeExpenditures);
      const coTotals = sumFundUtilizationExpenditures(coExpenditures);
      const communityBasedTotals = sumFundUtilizationExpenditures(
        communityBasedExpenditures,
      );
      const grandTotals = sumFundUtilizationExpenditures(expenditures);

      return {
        id: item.id,
        province: item.province,
        provinceLabel: provinceLabels[item.province] || item.province,
        year: item.year,
        fundSource: item.fundSource,
        implementingOffice: item.implementingOffice,
        projectTitle: item.projectTitle,
        preparedByName: item.preparedByName,
        approvedByName: item.approvedByName,
        totalAllotment: Number(item.totalAllotment),
        psExpenditures,
        mooeExpenditures,
        coExpenditures,
        communityBasedExpenditures,
        psTotals,
        mooeTotals,
        coTotals,
        communityBasedTotals,
        grandTotals,
      } satisfies FundUtilizationDetailExportData;
    },
    FUND_UTILIZATION_TTL,
  );
}
