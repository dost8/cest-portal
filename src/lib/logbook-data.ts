import { Prisma } from "@prisma/client";
import { endOfDay, format, subMonths } from "date-fns";
import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import {
  getScopedProvince,
  normalizeProvinceName,
  type User,
} from "@/lib/permissions";

export const VALID_LOGBOOK_TYPES = [
  "internal",
  "incoming",
  "outgoing",
] as const;

export type LogbookType = (typeof VALID_LOGBOOK_TYPES)[number];

export interface LogbookPaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface LogbookStatsData {
  totalEntries: number;
  internalDone: number;
  internalOngoing: number;
  incomingReceived: number;
  outgoingDone: number;
  tabCounts: Record<LogbookType, number>;
  monthlyTrend: { month: string; count: number }[];
  statusDistribution: { status: string; count: number }[];
  documentTypes: { type: string; count: number }[];
  availableStatuses: string[];
  availableDocumentTypes: string[];
}

const LOGBOOK_PAGE_TTL = 60 * 1000;
const LOGBOOK_STATS_TTL = 60 * 1000;
const LOGBOOK_DUPLICATES_TTL = 30 * 1000;

type CountValue = bigint | number | string | null | undefined;

const toCount = (value: CountValue) => Number(value || 0);

export function getLogbookScopeFilter(
  viewer?: User | null,
): Prisma.LogbookWhereInput | null {
  if (!viewer) return null;

  const scopedProvince = getScopedProvince(viewer);
  return scopedProvince
    ? { province: normalizeProvinceName(scopedProvince) || scopedProvince }
    : null;
}

const parseAttachmentLinks = (links: unknown): string[] => {
  if (!links) return [];
  if (Array.isArray(links)) {
    return links.filter((link): link is string => typeof link === "string");
  }
  if (typeof links === "string") {
    try {
      const parsed = JSON.parse(links);
      return Array.isArray(parsed)
        ? parsed.filter((link): link is string => typeof link === "string")
        : [];
    } catch {
      return [];
    }
  }
  return [];
};

export const normalizeLogbookEntry = <T extends Record<string, any>>(
  entry: T,
) => ({
  ...entry,
  date: entry.date ? format(new Date(entry.date), "yyyy-MM-dd") : "",
  dateReleasedCheck: entry.dateReleasedCheck
    ? format(new Date(entry.dateReleasedCheck), "yyyy-MM-dd")
    : null,
  attachmentLinks: parseAttachmentLinks(entry.attachmentLinks),
});

const buildLogbookWhere = ({
  type,
  search,
  status,
  startDate,
  endDate,
  viewer,
}: {
  type: LogbookType;
  search?: string | null;
  status?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  viewer?: User | null;
}): Prisma.LogbookWhereInput => {
  const filters: Prisma.LogbookWhereInput[] = [{ type }];
  const scopeFilter = getLogbookScopeFilter(viewer);
  if (scopeFilter) filters.push(scopeFilter);

  if (search) {
    filters.push({
      OR: [
        { code: { contains: search, mode: "insensitive" } },
        { documentTitle: { contains: search, mode: "insensitive" } },
        { documentType: { contains: search, mode: "insensitive" } },
        { remarks: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  if (status) {
    filters.push({ status });
  }

  if (startDate || endDate) {
    const dateFilter: Prisma.DateTimeFilter = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = endOfDay(new Date(endDate));
    filters.push({ date: dateFilter });
  }

  return filters.length === 1 ? filters[0] : { AND: filters };
};

const buildLogbookOrderBy = (
  sortBy: string,
  sortOrder: Prisma.SortOrder,
): Prisma.LogbookOrderByWithRelationInput[] => {
  switch (sortBy) {
    case "code":
      return [{ code: sortOrder }, { date: "desc" }, { time: "desc" }];
    case "documentTitle":
      return [{ documentTitle: sortOrder }, { date: "desc" }, { time: "desc" }];
    case "status":
      return [{ status: sortOrder }, { date: "desc" }, { time: "desc" }];
    case "date":
    default:
      return [{ date: sortOrder }, { time: sortOrder }];
  }
};

export async function getLogbookStats(
  viewer?: User | null,
): Promise<LogbookStatsData> {
  const scopeFilter = getLogbookScopeFilter(viewer);
  const whereSql = scopeFilter?.province
    ? Prisma.sql`WHERE "province" = ${scopeFilter.province as string}`
    : Prisma.empty;
  const andScopeSql = scopeFilter?.province
    ? Prisma.sql`AND "province" = ${scopeFilter.province as string}`
    : Prisma.empty;

  return dbCache.get(
    `logbook:stats:${scopeFilter?.province ?? "all"}`,
    async () => {
      const now = new Date();
      const oldestTrendMonth = subMonths(now, 11);
      const trendStart = new Date(
        oldestTrendMonth.getFullYear(),
        oldestTrendMonth.getMonth(),
        1,
      );
      const tabCounts: Record<LogbookType, number> = {
        internal: 0,
        incoming: 0,
        outgoing: 0,
      };

      const [
        totalEntries,
        typeRows,
        statusRows,
        documentTypeRows,
        monthlyRows,
        actionRows,
      ] = await Promise.all([
        prisma.logbook.count({ where: scopeFilter ?? undefined }),
        prisma.logbook.groupBy({
          by: ["type"],
          where: scopeFilter ?? undefined,
          _count: { _all: true },
        } as any),
        prisma.logbook.groupBy({
          by: ["status"],
          where: scopeFilter ?? undefined,
          _count: { _all: true },
        } as any),
        prisma.logbook.groupBy({
          by: ["documentType"],
          where: { ...(scopeFilter ?? {}), documentType: { not: null } },
          _count: { _all: true },
        } as any),
        prisma.$queryRaw<
          Array<{ monthKey: string; count: CountValue }>
        >(Prisma.sql`
          SELECT
            to_char(date_trunc('month', "date"), 'YYYY-MM') AS "monthKey",
            COUNT(*)::bigint AS "count"
          FROM "Logbook"
          WHERE "date" >= ${trendStart}
            ${andScopeSql}
          GROUP BY date_trunc('month', "date")
          ORDER BY date_trunc('month', "date")
        `),
        prisma.$queryRaw<
          Array<{
            internalDone: CountValue;
            internalOngoing: CountValue;
            incomingReceived: CountValue;
            outgoingDone: CountValue;
          }>
        >(Prisma.sql`
          SELECT
            COUNT(*) FILTER (
              WHERE "type" = 'internal' AND lower(trim("status")) = 'done'
            )::bigint AS "internalDone",
            COUNT(*) FILTER (
              WHERE "type" = 'internal' AND lower(trim("status")) = 'ongoing'
            )::bigint AS "internalOngoing",
            COUNT(*) FILTER (
              WHERE "type" = 'incoming' AND lower(trim("status")) = 'received'
            )::bigint AS "incomingReceived",
            COUNT(*) FILTER (
              WHERE "type" = 'outgoing' AND lower(trim("status")) = 'done'
            )::bigint AS "outgoingDone"
          FROM "Logbook"
          ${whereSql}
        `),
      ]);

      for (const row of typeRows as Array<{
        type: string;
        _count: { _all: CountValue };
      }>) {
        const type = row.type as LogbookType;
        if (type in tabCounts) {
          tabCounts[type] = toCount(row._count?._all);
        }
      }

      const statusDistribution = (
        statusRows as Array<{ status: string; _count: { _all: CountValue } }>
      )
        .map((row) => ({
          status: row.status?.trim() || "",
          count: toCount(row._count?._all),
        }))
        .filter((row) => row.status)
        .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));

      const documentTypes = (
        documentTypeRows as Array<{
          documentType: string | null;
          _count: { _all: CountValue };
        }>
      )
        .map((row) => ({
          type: row.documentType?.trim() || "",
          count: toCount(row._count?._all),
        }))
        .filter((row) => row.type)
        .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

      const monthCounts = new Map<string, number>();
      for (const row of monthlyRows) {
        monthCounts.set(row.monthKey, toCount(row.count));
      }

      const monthlyTrend = Array.from({ length: 12 }, (_, index) => {
        const monthDate = subMonths(now, 11 - index);
        const monthKey = format(monthDate, "yyyy-MM");
        return {
          month: format(monthDate, "MMM yyyy"),
          count: monthCounts.get(monthKey) || 0,
        };
      });
      const actionCounts = actionRows[0];

      return {
        totalEntries,
        internalDone: toCount(actionCounts?.internalDone),
        internalOngoing: toCount(actionCounts?.internalOngoing),
        incomingReceived: toCount(actionCounts?.incomingReceived),
        outgoingDone: toCount(actionCounts?.outgoingDone),
        tabCounts,
        monthlyTrend,
        statusDistribution,
        documentTypes,
        availableStatuses: statusDistribution
          .map((row) => row.status)
          .sort((a, b) => a.localeCompare(b)),
        availableDocumentTypes: documentTypes
          .map((row) => row.type)
          .sort((a, b) => a.localeCompare(b)),
      };
    },
    LOGBOOK_STATS_TTL,
  );
}

export async function getLogbookPageData({
  type,
  search,
  status,
  startDate,
  endDate,
  page,
  limit,
  sortBy,
  sortOrder,
  viewer,
}: {
  type: LogbookType;
  search?: string | null;
  status?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: Prisma.SortOrder;
  viewer?: User | null;
}) {
  const where = buildLogbookWhere({
    type,
    search,
    status,
    startDate,
    endDate,
    viewer,
  });
  const orderBy = buildLogbookOrderBy(sortBy, sortOrder);
  const skip = (page - 1) * limit;
  const scopeKey = getLogbookScopeFilter(viewer)?.province ?? "all";
  const cacheKey = `logbook:page:${JSON.stringify({
    type,
    scope: scopeKey,
    search: search || null,
    status: status || null,
    startDate: startDate || null,
    endDate: endDate || null,
    page,
    limit,
    sortBy,
    sortOrder,
  })}`;

  const [pageData, stats] = await Promise.all([
    dbCache.get(
      cacheKey,
      async () => {
        const [items, total] = await Promise.all([
          prisma.logbook.findMany({
            where,
            orderBy,
            skip,
            take: limit,
          }),
          prisma.logbook.count({ where }),
        ]);

        return {
          items: items.map(normalizeLogbookEntry),
          pagination: {
            page,
            limit,
            total,
            totalPages: total === 0 ? 0 : Math.ceil(total / limit),
            hasNext: page * limit < total,
            hasPrev: page > 1,
          } satisfies LogbookPaginationData,
        };
      },
      LOGBOOK_PAGE_TTL,
    ),
    getLogbookStats(viewer),
  ]);

  return {
    ...pageData,
    stats,
  };
}

export async function getLogbookDuplicateGroups(
  type: LogbookType,
  viewer?: User | null,
) {
  const scopeFilter = getLogbookScopeFilter(viewer);
  const andScopeSql = scopeFilter?.province
    ? Prisma.sql`AND "province" = ${scopeFilter.province as string}`
    : Prisma.empty;

  return dbCache.get(
    `logbook:duplicates:${type}:${scopeFilter?.province ?? "all"}`,
    async () => {
      const items = await prisma.$queryRaw<
        Array<Record<string, any>>
      >(Prisma.sql`
        WITH duplicate_keys AS (
          SELECT
            lower(trim("documentTitle")) AS "normalizedTitle",
            "date"::date AS "dateKey"
          FROM "Logbook"
          WHERE "type" = ${type}
            AND nullif(trim("documentTitle"), '') IS NOT NULL
            ${andScopeSql}
          GROUP BY lower(trim("documentTitle")), "date"::date
          HAVING COUNT(*) > 1
        )
        SELECT l.*
        FROM "Logbook" l
        INNER JOIN duplicate_keys d
          ON lower(trim(l."documentTitle")) = d."normalizedTitle"
          AND l."date"::date = d."dateKey"
        WHERE l."type" = ${type}
          ${andScopeSql}
        ORDER BY l."date" DESC, l."time" DESC
      `);
      const normalizedItems = items.map(normalizeLogbookEntry);
      const grouped = new Map<string, typeof normalizedItems>();

      for (const item of normalizedItems) {
        const documentTitle = item.documentTitle?.trim();
        if (!documentTitle) continue;

        const duplicateKey = `${documentTitle.toLowerCase()}|${item.date || "no-date"}`;
        const current = grouped.get(duplicateKey) || [];
        current.push(item);
        grouped.set(duplicateKey, current);
      }

      return Array.from(grouped.values())
        .filter((entries) => entries.length > 1)
        .map((entries) => ({
          title: `${entries[0].documentTitle} - ${format(new Date(entries[0].date), "MMM dd, yyyy")}`,
          entries,
        }));
    },
    LOGBOOK_DUPLICATES_TTL,
  );
}

export async function getLogbookExportData({
  type,
  search,
  status,
  startDate,
  endDate,
  maxRows,
  viewer,
}: {
  type: LogbookType;
  search?: string | null;
  status?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  maxRows?: number;
  viewer?: User | null;
}) {
  const normalizedStatus = status && status !== "all" ? status : null;
  const safeMaxRows =
    typeof maxRows === "number" && maxRows > 0 ? Math.floor(maxRows) : null;
  const where = buildLogbookWhere({
    type,
    search,
    status: normalizedStatus,
    startDate,
    endDate,
    viewer,
  });
  const scopeKey = getLogbookScopeFilter(viewer)?.province ?? "all";

  return dbCache.get(
    `logbook:export:${JSON.stringify({
      type,
      scope: scopeKey,
      search: search || null,
      status: normalizedStatus,
      startDate: startDate || null,
      endDate: endDate || null,
      maxRows: safeMaxRows,
    })}`,
    async () => {
      const items = await prisma.logbook.findMany({
        where,
        orderBy: [{ date: "desc" }, { time: "desc" }],
        ...(safeMaxRows ? { take: safeMaxRows + 1 } : {}),
      });

      return items.map(normalizeLogbookEntry);
    },
    LOGBOOK_PAGE_TTL,
  );
}
