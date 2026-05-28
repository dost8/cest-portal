import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { provinceLabels } from "@/lib/types";
import { buildYearOptions } from "@/lib/year-options";
import { Prisma } from "@prisma/client";

export interface BudgetItem {
  id: string;
  province: string;
  year: number;
  allotted: number;
  ciiGia: number;
  leverageFund: number;
  dostInvested: number;
  actualUtilized: number;
  counterpart: number;
  cest2: number;
  others: number;
}

export interface BudgetPaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface BudgetAnalytics {
  utilizationRate: number;
  leverageRatio: number;
  variance: number;
  trendDirection: "up" | "down" | "stable";
  trendPercentage: number;
}

export interface BudgetStatsData {
  totalItems: number;
  totalAllotted: number;
  totalInvested: number;
  totalUtilized: number;
  totalCounterpart: number;
  analytics: BudgetAnalytics;
}

export interface BudgetExportRow extends BudgetItem {
  provinceLabel: string;
  utilizationRate: number;
  variance: number;
}

export interface BudgetExportSummary {
  totalItems: number;
  totalLeverageFund: number;
  totalAllotted: number;
  totalCiiGia: number;
  totalInvested: number;
  totalUtilized: number;
  totalCounterpart: number;
  totalCest2: number;
  totalOthers: number;
  utilizationRate: number;
  variance: number;
}

const BUDGET_TTL = 60 * 1000;
const BUDGET_OPTIONS_TTL = 5 * 60 * 1000;

export function normalizeBudgetProvince(province: string | null | undefined) {
  if (!province) return "";
  return province === "CEST RPMO" ? "CEST_RPMO" : province;
}

function getBudgetProvinceAliases(province: string) {
  const normalized = normalizeBudgetProvince(province);
  return normalized === "CEST_RPMO" ? ["CEST_RPMO", "CEST RPMO"] : [normalized];
}

function serializeBudgetItem(item: BudgetItem): BudgetItem {
  return {
    ...item,
    province: normalizeBudgetProvince(item.province),
    allotted: Number(item.allotted),
    ciiGia: Number(item.ciiGia),
    leverageFund: Number(item.leverageFund),
    dostInvested: Number(item.dostInvested),
    actualUtilized: Number(item.actualUtilized),
    counterpart: Number(item.counterpart),
    cest2: Number(item.cest2),
    others: Number(item.others),
  };
}

function getMatchingBudgetProvinces(search: string) {
  const query = search.trim().toLowerCase();
  if (!query) return [];

  const matches = new Set<string>();

  for (const [province, label] of Object.entries(provinceLabels)) {
    const normalizedProvince = normalizeBudgetProvince(province);
    const searchableValues = [
      province,
      normalizedProvince,
      province.replace(/_/g, " "),
      normalizedProvince.replace(/_/g, " "),
      label,
    ];

    if (searchableValues.some((value) => value.toLowerCase().includes(query))) {
      for (const alias of getBudgetProvinceAliases(normalizedProvince)) {
        matches.add(alias);
      }
    }
  }

  return Array.from(matches);
}

function matchesUtilizationFilter(
  item: BudgetItem,
  utilizationFilter?: string | null,
) {
  if (!utilizationFilter) return true;

  const utilizationRate =
    item.allotted > 0
      ? (Number(item.actualUtilized) / Number(item.allotted)) * 100
      : 0;

  switch (utilizationFilter) {
    case "high":
      return utilizationRate >= 80;
    case "medium":
      return utilizationRate >= 50 && utilizationRate < 80;
    case "low":
      return utilizationRate < 50;
    default:
      return true;
  }
}

function calculateBudgetAnalytics(items: BudgetItem[]): BudgetAnalytics {
  const totalAllotted = items.reduce((sum, item) => sum + item.allotted, 0);
  const totalUtilized = items.reduce(
    (sum, item) => sum + item.actualUtilized,
    0,
  );
  const totalLeverage = items.reduce((sum, item) => sum + item.leverageFund, 0);

  const utilizationRate =
    totalAllotted > 0 ? (totalUtilized / totalAllotted) * 100 : 0;
  const leverageRatio =
    totalAllotted > 0 ? (totalLeverage / totalAllotted) * 100 : 0;
  const variance =
    totalAllotted > 0
      ? ((totalAllotted - totalUtilized) / totalAllotted) * 100
      : 0;

  const yearTotals = Array.from(
    items.reduce((map, item) => {
      const current = map.get(item.year) ?? 0;
      map.set(item.year, current + item.allotted);
      return map;
    }, new Map<number, number>()),
  ).sort((a, b) => a[0] - b[0]);

  let trendDirection: BudgetAnalytics["trendDirection"] = "stable";
  let trendPercentage = 0;

  if (yearTotals.length >= 2) {
    const [, previousTotal] = yearTotals[yearTotals.length - 2];
    const [, currentTotal] = yearTotals[yearTotals.length - 1];

    if (previousTotal > 0) {
      trendPercentage = ((currentTotal - previousTotal) / previousTotal) * 100;
      trendDirection =
        trendPercentage > 2 ? "up" : trendPercentage < -2 ? "down" : "stable";
    }
  }

  return {
    utilizationRate,
    leverageRatio,
    variance,
    trendDirection,
    trendPercentage,
  };
}

function toBudgetExportRow(item: BudgetItem): BudgetExportRow {
  const utilizationRate =
    item.allotted > 0
      ? (Number(item.actualUtilized) / Number(item.allotted)) * 100
      : 0;
  const variance =
    item.allotted > 0
      ? ((Number(item.allotted) - Number(item.actualUtilized)) /
          Number(item.allotted)) *
        100
      : 0;
  const normalizedProvince = normalizeBudgetProvince(item.province);

  return {
    ...item,
    province: normalizedProvince,
    provinceLabel:
      provinceLabels[normalizedProvince] ||
      normalizedProvince.replace(/_/g, " "),
    utilizationRate,
    variance,
  };
}

function createEmptyBudgetExportSummary(): BudgetExportSummary {
  return {
    totalItems: 0,
    totalLeverageFund: 0,
    totalAllotted: 0,
    totalCiiGia: 0,
    totalInvested: 0,
    totalUtilized: 0,
    totalCounterpart: 0,
    totalCest2: 0,
    totalOthers: 0,
    utilizationRate: 0,
    variance: 0,
  };
}

export async function getBudgetOverviewData({
  scopedProvince,
  year,
  search,
  minBudget,
  maxBudget,
  utilizationFilter,
  page = 1,
  limit = 25,
}: {
  scopedProvince?: string | null;
  year?: number | null;
  search?: string | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  utilizationFilter?: string | null;
  page?: number;
  limit?: number;
}) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const normalizedScopedProvince = scopedProvince
    ? normalizeBudgetProvince(scopedProvince)
    : null;
  const trimmedSearch = search?.trim() || "";

  const where: Prisma.BudgetAllocationWhereInput = {};
  if (normalizedScopedProvince) {
    where.province = { in: getBudgetProvinceAliases(normalizedScopedProvince) };
  }
  if (typeof year === "number" && !Number.isNaN(year)) {
    where.year = year;
  }
  if (minBudget !== null && minBudget !== undefined) {
    where.allotted = {
      ...(where.allotted as Prisma.FloatFilter | undefined),
      gte: minBudget,
    };
  }
  if (maxBudget !== null && maxBudget !== undefined) {
    where.allotted = {
      ...(where.allotted as Prisma.FloatFilter | undefined),
      lte: maxBudget,
    };
  }

  const provinceMatches = trimmedSearch
    ? getMatchingBudgetProvinces(trimmedSearch)
    : [];
  if (trimmedSearch && provinceMatches.length === 0) {
    return {
      items: [] as BudgetItem[],
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: safePage > 1,
      } satisfies BudgetPaginationData,
      stats: {
        totalItems: 0,
        totalAllotted: 0,
        totalInvested: 0,
        totalUtilized: 0,
        totalCounterpart: 0,
        analytics: calculateBudgetAnalytics([]),
      } satisfies BudgetStatsData,
      availableYears: await dbCache.get(
        `budget:options:${normalizedScopedProvince || "all"}`,
        async () => {
          const rows = await prisma.budgetAllocation.findMany({
            where: normalizedScopedProvince
              ? {
                  province: {
                    in: getBudgetProvinceAliases(normalizedScopedProvince),
                  },
                }
              : undefined,
            select: { year: true },
          });
          return buildYearOptions(rows.map((row) => row.year));
        },
        BUDGET_OPTIONS_TTL,
      ),
    };
  }

  if (provinceMatches.length > 0) {
    const provinceFilter: Prisma.BudgetAllocationWhereInput = {
      province: { in: provinceMatches },
    };

    if (where.AND && Array.isArray(where.AND)) {
      where.AND = [...where.AND, provinceFilter];
    } else if (Object.keys(where).length > 0) {
      Object.assign(where, { AND: [provinceFilter] });
    } else {
      Object.assign(where, provinceFilter);
    }
  }

  const filteredKey = `budget:filtered:${JSON.stringify({
    scopedProvince: normalizedScopedProvince,
    year: year ?? null,
    search: trimmedSearch || null,
    minBudget: minBudget ?? null,
    maxBudget: maxBudget ?? null,
    utilizationFilter: utilizationFilter || null,
  })}`;

  const [filteredItems, availableYears] = await Promise.all([
    dbCache.get(
      filteredKey,
      async () => {
        const rows = await prisma.budgetAllocation.findMany({
          where,
          orderBy: [{ year: "desc" }, { province: "asc" }],
        });

        return rows
          .map((row) => serializeBudgetItem(row as BudgetItem))
          .filter((item) => matchesUtilizationFilter(item, utilizationFilter));
      },
      BUDGET_TTL,
    ),
    dbCache.get(
      `budget:options:${normalizedScopedProvince || "all"}`,
      async () => {
        const rows = await prisma.budgetAllocation.findMany({
          where: normalizedScopedProvince
            ? {
                province: {
                  in: getBudgetProvinceAliases(normalizedScopedProvince),
                },
              }
            : undefined,
          select: { year: true },
        });
        return buildYearOptions(rows.map((row) => row.year));
      },
      BUDGET_OPTIONS_TTL,
    ),
  ]);

  const total = filteredItems.length;
  const pagedItems = filteredItems.slice(
    (safePage - 1) * safeLimit,
    safePage * safeLimit,
  );
  const analytics = calculateBudgetAnalytics(filteredItems);

  return {
    items: pagedItems,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      hasNext: safePage * safeLimit < total,
      hasPrev: safePage > 1,
    } satisfies BudgetPaginationData,
    stats: {
      totalItems: total,
      totalAllotted: filteredItems.reduce(
        (sum, item) => sum + item.allotted,
        0,
      ),
      totalInvested: filteredItems.reduce(
        (sum, item) => sum + item.dostInvested,
        0,
      ),
      totalUtilized: filteredItems.reduce(
        (sum, item) => sum + item.actualUtilized,
        0,
      ),
      totalCounterpart: filteredItems.reduce(
        (sum, item) => sum + item.counterpart,
        0,
      ),
      analytics,
    } satisfies BudgetStatsData,
    availableYears,
  };
}

export async function getBudgetExportData({
  scopedProvince,
  year,
  search,
  minBudget,
  maxBudget,
  utilizationFilter,
}: {
  scopedProvince?: string | null;
  year?: number | null;
  search?: string | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  utilizationFilter?: string | null;
}) {
  const normalizedScopedProvince = scopedProvince
    ? normalizeBudgetProvince(scopedProvince)
    : null;
  const where: Prisma.BudgetAllocationWhereInput = {};
  const trimmedSearch = search?.trim() || "";

  if (normalizedScopedProvince) {
    where.province = { in: getBudgetProvinceAliases(normalizedScopedProvince) };
  }

  if (typeof year === "number" && !Number.isNaN(year)) {
    where.year = year;
  }

  if (minBudget !== null && minBudget !== undefined) {
    where.allotted = {
      ...(where.allotted as Prisma.FloatFilter | undefined),
      gte: minBudget,
    };
  }

  if (maxBudget !== null && maxBudget !== undefined) {
    where.allotted = {
      ...(where.allotted as Prisma.FloatFilter | undefined),
      lte: maxBudget,
    };
  }

  const provinceMatches = trimmedSearch
    ? getMatchingBudgetProvinces(trimmedSearch)
    : [];
  if (trimmedSearch && provinceMatches.length === 0) {
    return {
      items: [] as BudgetExportRow[],
      summary: createEmptyBudgetExportSummary(),
    };
  }

  if (provinceMatches.length > 0) {
    const provinceFilter: Prisma.BudgetAllocationWhereInput = {
      province: { in: provinceMatches },
    };

    if (Array.isArray(where.AND)) {
      where.AND = [...where.AND, provinceFilter];
    } else if (Object.keys(where).length > 0) {
      Object.assign(where, { AND: [provinceFilter] });
    } else {
      Object.assign(where, provinceFilter);
    }
  }

  const items = await dbCache.get(
    `budget:export:${JSON.stringify({
      scopedProvince: normalizedScopedProvince,
      year: year ?? null,
      search: trimmedSearch || null,
      minBudget: minBudget ?? null,
      maxBudget: maxBudget ?? null,
      utilizationFilter: utilizationFilter || null,
    })}`,
    async () => {
      const rows = await prisma.budgetAllocation.findMany({
        where,
        select: {
          id: true,
          province: true,
          year: true,
          allotted: true,
          ciiGia: true,
          leverageFund: true,
          dostInvested: true,
          actualUtilized: true,
          counterpart: true,
          cest2: true,
          others: true,
        },
        orderBy: [{ year: "asc" }, { province: "asc" }],
      });

      return rows
        .map((row) => serializeBudgetItem(row as BudgetItem))
        .filter((item) => matchesUtilizationFilter(item, utilizationFilter))
        .map(toBudgetExportRow);
    },
    BUDGET_TTL,
  );

  const summary = items.reduce<BudgetExportSummary>((totals, item) => {
    totals.totalItems += 1;
    totals.totalLeverageFund += item.leverageFund;
    totals.totalAllotted += item.allotted;
    totals.totalCiiGia += item.ciiGia;
    totals.totalInvested += item.dostInvested;
    totals.totalUtilized += item.actualUtilized;
    totals.totalCounterpart += item.counterpart;
    totals.totalCest2 += item.cest2;
    totals.totalOthers += item.others;
    return totals;
  }, createEmptyBudgetExportSummary());

  if (summary.totalAllotted > 0) {
    summary.utilizationRate =
      (summary.totalUtilized / summary.totalAllotted) * 100;
    summary.variance =
      ((summary.totalAllotted - summary.totalUtilized) /
        summary.totalAllotted) *
      100;
  }

  return {
    items,
    summary,
  };
}
