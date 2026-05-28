import { prisma } from "@/lib/prisma";
import { dbCache } from "@/lib/db-cache";
import { logger } from "@/lib/logger";
import { getAnnouncementAttachmentPath } from "@/lib/announcement-delivery";
import { cache } from "react";

function isMissingAnnouncementTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeError = error as { code?: string; message?: string };
  return (
    maybeError.code === "P2021" ||
    Boolean(
      maybeError.message?.includes(
        "The table `public.Announcement` does not exist",
      ),
    )
  );
}

export interface DashboardFilters {
  startDate?: Date;
  endDate?: Date;
  province?: string;
  year?: number;
  search?: string;
}

export interface DashboardKPIs {
  totalProjects: number;
  totalActive: number;
  totalCompleted: number;
  overdueReports: number;
  overdueLiquidations: number;
  totalFunding: number;
  cestFunding: number;
  giaFunding: number;
  otherFunding: number;
  totalCounterpartFunding: number;
  pendingDonation: number;
  unliquidatedCount: number;
}

export interface DashboardData {
  kpis: DashboardKPIs;
  provinceData: {
    province: string;
    count: number;
    dostFunding: number;
    counterpartFunding: number;
  }[];
  statusData: { status: string; count: number }[];
  yearData: {
    year: number;
    count: number;
    funding: number;
    counterpart: number;
  }[];
  liquidationData: { status: string; count: number }[];
  entryPointData: { name: string; count: number }[];
  provinceComparisonData: {
    province: string;
    count: number;
    dostFunding: number;
    counterpartFunding: number;
    beneficiaries: number;
    liquidationRate: number;
  }[];
  utilizationData: {
    year: number;
    invested: number;
    utilized: number;
    unexpended: number;
  }[];
  recentProjects: {
    id: string;
    cestCode: string;
    title: string;
    province: string;
    status: string;
    updatedAt: string;
  }[];
  announcements: {
    id: string;
    title: string;
    content: string;
    attachmentName: string | null;
    attachmentUrl: string | null;
    channels: string[];
    createdByName: string;
    createdAt: string;
  }[];
  entryPointsByProvince: {
    province: string;
    health: number;
    economic: number;
    drrm: number;
    environmental: number;
    hrd: number;
  }[];
  projectStatusByProvince: {
    province: string;
    unliquidatedOngoing: number;
    timeLapsed: number;
    partialLiquidation: number;
    liquidated: number;
    terminated: number;
  }[];
  donationSummaryByProvince: {
    province: string;
    forDonation: number;
    donated: number;
  }[];
  projectDurationByProvince: {
    province: string;
    ongoing: number;
    completed: number;
    terminated: number;
    total: number;
  }[];
  financialSummaryByProvince: {
    province: string;
    years: {
      year: number;
      count: number;
      dostFunding: number;
      amountLiquidated: number;
      counterpartFunding: number;
    }[];
    totals: {
      count: number;
      dostFunding: number;
      amountLiquidated: number;
      counterpartFunding: number;
    };
  }[];
  financialYears: number[];
}

type DashboardAnalyticsData = Omit<DashboardData, "announcements">;

const DASHBOARD_ANALYTICS_TTL = 2 * 60 * 1000;
const DASHBOARD_FILTERS_TTL = 5 * 60 * 1000;
const DASHBOARD_QUERY_CONCURRENCY = 6;
const ORDERED_PROVINCES = [
  "BILIRAN",
  "LEYTE",
  "SOUTHERN_LEYTE",
  "SAMAR",
  "EASTERN_SAMAR",
  "NORTHERN_SAMAR",
] as const;

function serializeDashboardFilters(filters?: DashboardFilters) {
  return {
    startDate: filters?.startDate?.toISOString() || null,
    endDate: filters?.endDate?.toISOString() || null,
    province: filters?.province || null,
    year: filters?.year ?? null,
    search: filters?.search || null,
  };
}

function getDashboardAnalyticsCacheKey(
  role: string,
  province: string | null,
  email: string | null,
  filters?: DashboardFilters,
) {
  return `dashboard:analytics:${JSON.stringify({
    role,
    province: province || null,
    email: email || null,
    filters: serializeDashboardFilters(filters),
  })}`;
}

function getDashboardFiltersCacheKey(
  role: string,
  province: string | null,
  email: string | null,
) {
  return `dashboard:filters:${JSON.stringify({
    role,
    province: province || null,
    email: email || null,
  })}`;
}

async function runDashboardQueries(
  tasks: Array<() => Promise<any>>,
): Promise<any[]> {
  const runTask = async (task: () => Promise<any>, index: number) => {
    try {
      return await task();
    } catch (error: any) {
      const isTimeout =
        error?.code === "ETIMEDOUT" ||
        error?.meta?.code === "ETIMEDOUT" ||
        String(error?.message || "").includes("ETIMEDOUT");

      if (!isTimeout) {
        throw error;
      }

      logger.warn("Dashboard query timed out; retrying once", {
        queryIndex: index,
        code: error?.code,
        meta: error?.meta,
      });

      await new Promise((resolve) => setTimeout(resolve, 500));
      return task();
    }
  };

  const results = new Array(tasks.length);

  for (
    let start = 0;
    start < tasks.length;
    start += DASHBOARD_QUERY_CONCURRENCY
  ) {
    const batch = tasks.slice(start, start + DASHBOARD_QUERY_CONCURRENCY);
    await Promise.all(
      batch.map(async (task, offset) => {
        const index = start + offset;
        results[index] = await runTask(task, index);
      }),
    );
  }

  return results;
}

const getWhereClause = (
  role: string,
  province: string | null,
  email: string | null,
  filters?: DashboardFilters,
) => {
  const andClauses: any[] = [];
  const baseClause: any = {
    isDraft: false,
    deleted: false,
    ...(role === "COORDINATOR" && province
      ? { province: province as any }
      : role === "DATA_MANAGER" && province
        ? { province: province as any }
        : {}),
  };

  if (role === "PROJECT_LEADER") {
    andClauses.push(
      email
        ? {
            OR: [
              { projectLeaderEmail: email },
              { secondaryProjectLeaderEmail: email },
            ],
          }
        : { id: "__no_project_leader_email__" },
    );
  }

  if (filters?.province && (role === "ADMIN" || role === "SUPERADMIN")) {
    baseClause.province = filters.province;
  }

  if (filters?.year) {
    baseClause.year = filters.year;
  }

  if (filters?.search) {
    andClauses.push({
      OR: [
        { title: { contains: filters.search, mode: "insensitive" } },
        { cestCode: { contains: filters.search, mode: "insensitive" } },
        {
          implementingAgency: { contains: filters.search, mode: "insensitive" },
        },
        {
          secondaryImplementingAgency: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        { projectLeader: { contains: filters.search, mode: "insensitive" } },
        {
          secondaryProjectLeader: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  if (filters?.startDate || filters?.endDate) {
    baseClause.createdAt = {
      ...(filters.startDate && { gte: filters.startDate }),
      ...(filters.endDate && { lte: filters.endDate }),
    };
  }

  if (andClauses.length > 0) {
    baseClause.AND = andClauses;
  }

  return baseClause;
};

async function loadDashboardAnalytics(
  role: string,
  province: string | null,
  email: string | null,
  filters?: DashboardFilters,
): Promise<DashboardAnalyticsData> {
  const whereClause = getWhereClause(role, province, email, filters);
  const now = new Date();

  const dashboardQueryResults = await runDashboardQueries([
    () => prisma.project.count({ where: whereClause }),
    () =>
      prisma.project.count({ where: { ...whereClause, status: "ONGOING" } }),
    () =>
      prisma.project.count({
        where: { ...whereClause, status: { in: ["COMPLETED", "CLEARED"] } },
      }),
    () =>
      prisma.project.count({
        where: {
          ...whereClause,
          semestralDeadline: { lt: now },
          status: "ONGOING",
        },
      }),
    () =>
      prisma.project.count({
        where: {
          ...whereClause,
          liquidationDueDate: { lt: now },
          liquidationStatus: { in: ["FOR_LIQUIDATION", "UNLIQUIDATED"] },
        },
      }),
    () =>
      prisma.project.aggregate({
        where: whereClause,
        _sum: {
          dostFunding: true,
          counterpartFunding: true,
          secondaryFunding: true,
        },
      }),
    () =>
      prisma.project.aggregate({
        where: {
          ...whereClause,
          cestCode: { startsWith: "CEST-", mode: "insensitive" },
        },
        _sum: { dostFunding: true },
      }),
    () =>
      prisma.project.aggregate({
        where: {
          ...whereClause,
          cestCode: { startsWith: "GIA-", mode: "insensitive" },
        },
        _sum: { dostFunding: true },
      }),
    () =>
      prisma.project.count({
        where: { ...whereClause, donationStatus: "FOR_DONATION" },
      }),
    () =>
      prisma.project.count({
        where: { ...whereClause, liquidationStatus: "UNLIQUIDATED" },
      }),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: whereClause,
        _count: true,
        _sum: {
          dostFunding: true,
          counterpartFunding: true,
          secondaryFunding: true,
          noOfIndividualBeneficiaries: true,
        },
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["status"],
        where: whereClause,
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["year"],
        where: whereClause,
        _count: true,
        _sum: {
          dostFunding: true,
          counterpartFunding: true,
          secondaryFunding: true,
        },
        orderBy: { year: "asc" },
      }),
    () =>
      prisma.project.groupBy({
        by: ["liquidationStatus"],
        where: whereClause,
        _count: true,
      } as any),
    () =>
      prisma.project.findMany({
        where: whereClause,
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          cestCode: true,
          title: true,
          province: true,
          status: true,
          updatedAt: true,
        },
      }),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          status: "ONGOING",
          liquidationDueDate: { lt: now },
          liquidationStatus: {
            notIn: ["FULLY_LIQUIDATED", "PARTIALLY_LIQUIDATED"],
          },
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["year"],
        where: whereClause,
        _sum: {
          dostFunding: true,
          amountLiquidated: true,
          unexpendedBudget: true,
        },
        orderBy: { year: "asc" },
      }),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          cestHealth: true,
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          cestEconomic: true,
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          cestDrrm: true,
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          cestEnvironmental: true,
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province"],
        where: {
          ...whereClause,
          cestHrd: true,
        },
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province", "status", "liquidationStatus"],
        where: whereClause,
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province", "donationStatus"],
        where: whereClause,
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province", "status"],
        where: whereClause,
        _count: true,
      } as any),
    () =>
      prisma.project.groupBy({
        by: ["province", "year"],
        where: whereClause,
        _count: true,
        _sum: {
          dostFunding: true,
          amountLiquidated: true,
          counterpartFunding: true,
          secondaryFunding: true,
        },
      } as any),
  ]);

  const [
    totalProjects,
    totalActive,
    totalCompleted,
    overdueReports,
    overdueLiquidations,
    fundingTotals,
    cestFundingTotals,
    giaFundingTotals,
    pendingDonation,
    unliquidatedCount,
    projectsByProvince,
    projectsByStatus,
    projectsByYear,
    liquidationByStatus,
    recentProjects,
    timeLapsedByProvince,
    utilizationByYear,
    healthByProvince,
    economicByProvince,
    drrmByProvince,
    environmentalByProvince,
    hrdByProvince,
    statusLiquidationByProvince,
    donationStatusByProvince,
    statusByProvince,
    financialByProvinceYear,
  ] = dashboardQueryResults as [
    number,
    number,
    number,
    number,
    number,
    any,
    any,
    any,
    number,
    number,
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
    any[],
  ];

  const totalDostFunding = Number(fundingTotals._sum.dostFunding || 0);
  const cestFunding = Number(cestFundingTotals._sum.dostFunding || 0);
  const giaFunding = Number(giaFundingTotals._sum.dostFunding || 0);

  const kpis: DashboardKPIs = {
    totalProjects,
    totalActive,
    totalCompleted,
    overdueReports,
    overdueLiquidations,
    totalFunding: totalDostFunding,
    cestFunding,
    giaFunding,
    otherFunding: Math.max(0, totalDostFunding - cestFunding - giaFunding),
    totalCounterpartFunding:
      Number(fundingTotals._sum.counterpartFunding || 0) +
      Number(fundingTotals._sum.secondaryFunding || 0),
    pendingDonation,
    unliquidatedCount,
  };

  const provinceData = projectsByProvince.map((p: any) => ({
    province: p.province,
    count: p._count,
    dostFunding: Number(p._sum.dostFunding || 0),
    counterpartFunding:
      Number(p._sum.counterpartFunding || 0) +
      Number(p._sum.secondaryFunding || 0),
  }));

  const statusData = projectsByStatus.map(
    (s: { status: string; _count: number }) => ({
      status: s.status,
      count: s._count,
    }),
  );

  const yearData = projectsByYear.map((y: any) => ({
    year: y.year,
    count: y._count,
    funding: Number(y._sum.dostFunding || 0),
    counterpart:
      Number(y._sum.counterpartFunding || 0) +
      Number(y._sum.secondaryFunding || 0),
  }));

  const liquidationData = liquidationByStatus.map(
    (l: { liquidationStatus: string; _count: number }) => ({
      status: l.liquidationStatus,
      count: l._count,
    }),
  );

  const entryPointData = [
    {
      name: "Health & Nutrition",
      count: healthByProvince.reduce((acc, curr) => acc + curr._count, 0),
    },
    {
      name: "Economic Dev",
      count: economicByProvince.reduce((acc, curr) => acc + curr._count, 0),
    },
    {
      name: "DRRM/CCA",
      count: drrmByProvince.reduce((acc, curr) => acc + curr._count, 0),
    },
    {
      name: "Environmental",
      count: environmentalByProvince.reduce(
        (acc, curr) => acc + curr._count,
        0,
      ),
    },
    {
      name: "HRD",
      count: hrdByProvince.reduce((acc, curr) => acc + curr._count, 0),
    },
  ];

  const utilizationData = utilizationByYear.map((u: any) => ({
    year: u.year,
    invested: Number(u._sum.dostFunding || 0),
    utilized: Number(u._sum.amountLiquidated || 0),
    unexpended: Number(u._sum.unexpendedBudget || 0),
  }));

  // Reuse allProjectsForEntryPoints (already fetched) for province comparison — avoids extra DB round-trip
  const provinceComparisonData = projectsByProvince.map((p: any) => {
    const provProjects = statusLiquidationByProvince.filter(
      (pr) => pr.province === p.province,
    );
    const liquidated = provProjects
      .filter(
        (pr) =>
          pr.liquidationStatus === "FULLY_LIQUIDATED" ||
          pr.liquidationStatus === "CLEARED",
      )
      .reduce((sum, pr) => sum + pr._count, 0);
    const total = provProjects.reduce((sum, pr) => sum + pr._count, 0);
    const liqRate = total > 0 ? Math.round((liquidated / total) * 100) : 0;
    return {
      province: p.province,
      count: p._count,
      dostFunding: Number(p._sum.dostFunding || 0),
      counterpartFunding:
        Number(p._sum.counterpartFunding || 0) +
        Number(p._sum.secondaryFunding || 0),
      beneficiaries: Number(p._sum.noOfIndividualBeneficiaries || 0),
      liquidationRate: liqRate,
    };
  });

  // Province analytics — computed in-memory from already-fetched project data (no extra DB query)
  const entryPointsByProvince = ORDERED_PROVINCES.map((prov) => {
    return {
      province: prov,
      health: healthByProvince.find((p) => p.province === prov)?._count || 0,
      economic:
        economicByProvince.find((p) => p.province === prov)?._count || 0,
      drrm: drrmByProvince.find((p) => p.province === prov)?._count || 0,
      environmental:
        environmentalByProvince.find((p) => p.province === prov)?._count || 0,
      hrd: hrdByProvince.find((p) => p.province === prov)?._count || 0,
    };
  });

  const projectStatusByProvince = ORDERED_PROVINCES.map((prov) => {
    const provData = statusLiquidationByProvince.filter(
      (p) => p.province === prov,
    );

    let unliquidatedOngoing = 0,
      timeLapsed = 0,
      partialLiquidation = 0,
      liquidated = 0,
      terminated = 0;

    for (const p of provData) {
      if (p.status === "TERMINATED" || p.status === "SUSPENDED") {
        terminated += p._count;
      } else if (
        p.liquidationStatus === "FULLY_LIQUIDATED" ||
        p.status === "CLEARED"
      ) {
        liquidated += p._count;
      } else if (p.liquidationStatus === "PARTIALLY_LIQUIDATED") {
        partialLiquidation += p._count;
      } else {
        unliquidatedOngoing += p._count;
      }
    }

    // timeLapsed was computed separately
    const lapsedCount =
      timeLapsedByProvince.find((p) => p.province === prov)?._count || 0;
    timeLapsed = lapsedCount;
    unliquidatedOngoing = Math.max(0, unliquidatedOngoing - lapsedCount);

    return {
      province: prov,
      unliquidatedOngoing,
      timeLapsed,
      partialLiquidation,
      liquidated,
      terminated,
    };
  });

  const donationSummaryByProvince = ORDERED_PROVINCES.map((prov) => {
    const provData = donationStatusByProvince.filter(
      (p) => p.province === prov,
    );
    return {
      province: prov,
      forDonation:
        provData.find((p) => p.donationStatus === "FOR_DONATION")?._count || 0,
      donated:
        provData.find((p) => p.donationStatus === "DONATED")?._count || 0,
    };
  });

  const projectDurationByProvince = ORDERED_PROVINCES.map((prov) => {
    const provData = statusByProvince.filter((p) => p.province === prov);
    const ongoing = provData.find((p) => p.status === "ONGOING")?._count || 0;
    const completed =
      (provData.find((p) => p.status === "COMPLETED")?._count || 0) +
      (provData.find((p) => p.status === "CLEARED")?._count || 0);
    const terminated =
      (provData.find((p) => p.status === "TERMINATED")?._count || 0) +
      (provData.find((p) => p.status === "SUSPENDED")?._count || 0);

    return {
      province: prov,
      ongoing,
      completed,
      terminated,
      total: ongoing + completed + terminated,
    };
  });

  const financialYears = Array.from(
    new Set(financialByProvinceYear.map((p) => p.year as number)),
  ).sort() as number[];

  const financialSummaryByProvince = ORDERED_PROVINCES.map((prov) => {
    const provData = financialByProvinceYear.filter((p) => p.province === prov);
    const provYearData = financialYears.map((yr) => {
      const yp = provData.find((p) => p.year === yr);
      return {
        year: yr,
        count: yp?._count || 0,
        dostFunding: Number(yp?._sum.dostFunding || 0),
        amountLiquidated: Number(yp?._sum.amountLiquidated || 0),
        counterpartFunding:
          Number(yp?._sum.counterpartFunding || 0) +
          Number(yp?._sum.secondaryFunding || 0),
      };
    });
    const totals = {
      count: provData.reduce((s, p) => s + p._count, 0),
      dostFunding: provData.reduce(
        (s, p) => s + Number(p._sum.dostFunding || 0),
        0,
      ),
      amountLiquidated: provData.reduce(
        (s, p) => s + Number(p._sum.amountLiquidated || 0),
        0,
      ),
      counterpartFunding: provData.reduce(
        (s, p) =>
          s +
          Number(p._sum.counterpartFunding || 0) +
          Number(p._sum.secondaryFunding || 0),
        0,
      ),
    };
    return { province: prov, years: provYearData, totals };
  });

  return {
    kpis,
    provinceData,
    statusData,
    yearData,
    liquidationData,
    entryPointData,
    provinceComparisonData,
    utilizationData,
    recentProjects: recentProjects.map((p: any) => ({
      ...p,
      updatedAt: p.updatedAt.toISOString(),
    })),
    entryPointsByProvince,
    projectStatusByProvince,
    donationSummaryByProvince,
    projectDurationByProvince,
    financialSummaryByProvince,
    financialYears,
  };
}

export const getDashboardData = cache(
  async (
    role: string,
    province: string | null,
    email: string | null,
    filters?: DashboardFilters,
  ): Promise<DashboardData> => {
    const announcementQuery = prisma.announcement
      .findMany({
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          title: true,
          content: true,
          attachmentName: true,
          attachmentUrl: true,
          channels: true,
          createdByName: true,
          createdAt: true,
        },
      })
      .catch((error) => {
        if (isMissingAnnouncementTable(error)) {
          return [];
        }
        throw error;
      });

    const [analytics, announcements] = await Promise.all([
      dbCache.get(
        getDashboardAnalyticsCacheKey(role, province, email, filters),
        () => loadDashboardAnalytics(role, province, email, filters),
        DASHBOARD_ANALYTICS_TTL,
      ),
      announcementQuery,
    ]);

    return {
      ...analytics,
      announcements: announcements.map((announcement: any) => ({
        ...announcement,
        attachmentUrl: announcement.attachmentUrl
          ? getAnnouncementAttachmentPath(announcement.id)
          : null,
        channels: (() => {
          try {
            const parsed = JSON.parse(announcement.channels || "[]");
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })(),
        createdAt: announcement.createdAt.toISOString(),
      })),
    };
  },
);

export const getDashboardFilters = cache(
  async (role: string, province: string | null, email: string | null) => {
    const cacheKey = getDashboardFiltersCacheKey(role, province, email);

    return dbCache.get(
      cacheKey,
      async () => {
        const whereClause = getWhereClause(role, province, email);

        const [years, provinces] = await Promise.all([
          prisma.project.findMany({
            where: whereClause,
            select: { year: true },
            distinct: ["year"],
            orderBy: { year: "desc" },
          }),
          prisma.project.findMany({
            where: whereClause,
            select: { province: true },
            distinct: ["province"],
          }),
        ]);

        return {
          years: years.map((yearRow) => yearRow.year),
          provinces: Array.from(
            new Set(provinces.map((provinceRow) => provinceRow.province)),
          ),
        };
      },
      DASHBOARD_FILTERS_TTL,
    );
  },
);
