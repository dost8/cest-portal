import type { Prisma } from "@prisma/client";
import { dbCache } from "@/lib/db-cache";
import { logger } from "@/lib/logger";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const NOTIFICATION_LOG_PAGE_TTL = 60 * 1000;
const NOTIFICATION_LOG_STATS_TTL = 60 * 1000;

export interface NotificationViewer {
  id: string;
  role: string;
  province?: string | null;
  email?: string | null;
}

export interface NotificationLogListItem {
  id: string;
  projectId: string;
  triggerType: string;
  channel: string;
  recipient: string;
  sentAt: string;
  status: string;
  errorMsg: string | null;
  retriedAt: string | null;
  retryCount: number;
  project: {
    cestCode: string;
    title: string;
    province: string;
  } | null;
}

export interface NotificationLogPageData {
  notifications: NotificationLogListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NotificationLogStats {
  totalCount: number;
  sentDeliveredCount: number;
  failedBouncedCount: number;
  emailCount: number;
}

function isTimeoutError(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  const message = error instanceof Error ? error.message : String(error);

  return code === "P1001" || message.includes("ETIMEDOUT");
}

async function runNotificationLogQuery<T>(
  label: string,
  task: () => Promise<T>,
): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (!isTimeoutError(error)) {
      throw error;
    }

    logger.warn(
      `Retrying notification log query after timeout: ${label}`,
      error,
    );
    await new Promise((resolve) => setTimeout(resolve, 250));
    return task();
  }
}

function serializeNotification(notification: {
  id: string;
  projectId: string | null;
  triggerType: string | null;
  channel: string | null;
  recipient: string | null;
  sentAt: Date;
  status: string;
  errorMsg: string | null;
  retriedAt: Date | null;
  retryCount: number;
  project: {
    cestCode: string;
    title: string;
    province: string;
  } | null;
}): NotificationLogListItem {
  return {
    ...notification,
    projectId: notification.projectId || "",
    triggerType: notification.triggerType || "UNKNOWN",
    channel: notification.channel || "UNKNOWN",
    recipient: notification.recipient || "",
    sentAt: notification.sentAt.toISOString(),
    retriedAt: notification.retriedAt?.toISOString() || null,
  };
}

function buildNotificationLogWhere({
  viewer,
  search,
  province,
  type,
  channel,
  status,
  from,
  to,
  inAppOnly,
}: {
  viewer: NotificationViewer;
  search?: string | null;
  province?: string | null;
  type?: string | null;
  channel?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  inAppOnly?: boolean;
}): Prisma.NotificationLogWhereInput {
  const where: Prisma.NotificationLogWhereInput = {
    NOT: { status: "deleted" },
  };
  const projectVisibility = getProjectVisibilityFilter({
    id: viewer.id,
    role: viewer.role as any,
    province: viewer.province ?? undefined,
    email: viewer.email ?? undefined,
  } as any) as Prisma.ProjectWhereInput;
  const projectWhere: Prisma.ProjectWhereInput = { ...projectVisibility };

  if (type) where.triggerType = type;
  if (channel) where.channel = channel;
  if (status) where.status = status;

  if (from || to) {
    const sentAt: Prisma.DateTimeFilter = {};
    if (from) {
      const startDate = new Date(from);
      if (!Number.isNaN(startDate.getTime())) {
        sentAt.gte = startDate;
      }
    }
    if (to) {
      const endDate = new Date(to);
      if (!Number.isNaN(endDate.getTime())) {
        endDate.setHours(23, 59, 59, 999);
        sentAt.lte = endDate;
      }
    }
    if (sentAt.gte || sentAt.lte) {
      where.sentAt = sentAt;
    }
  }

  if (province && !projectWhere.province) {
    projectWhere.province = province;
  }

  if (Object.keys(projectWhere).length > 0) {
    where.project = { is: projectWhere };
  }

  const andFilters: Prisma.NotificationLogWhereInput[] = [];
  if (inAppOnly) {
    andFilters.push({
      OR: [
        { channel: "IN_APP" },
        { recipient: { contains: "IN_APP", mode: "insensitive" } },
      ],
    });
  }

  if (search) {
    andFilters.push({
      OR: [
        { recipient: { contains: search, mode: "insensitive" } },
        { triggerType: { contains: search, mode: "insensitive" } },
        {
          project: {
            is: { cestCode: { contains: search, mode: "insensitive" } },
          },
        },
        {
          project: { is: { title: { contains: search, mode: "insensitive" } } },
        },
      ],
    });
  }

  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  return where;
}

function buildNotificationLogOrderBy(
  sortField: string,
  sortOrder: "asc" | "desc",
): Prisma.NotificationLogOrderByWithRelationInput {
  const direction: Prisma.SortOrder = sortOrder === "asc" ? "asc" : "desc";

  switch (sortField) {
    case "sentAt":
    case "triggerType":
    case "channel":
    case "status":
      return {
        [sortField]: direction,
      } as Prisma.NotificationLogOrderByWithRelationInput;
    case "cestCode":
      return { project: { cestCode: direction } };
    default:
      return { sentAt: "desc" };
  }
}

export async function getNotificationLogPageData({
  viewer,
  page,
  pageSize,
  search,
  province,
  type,
  channel,
  status,
  from,
  to,
  sortField,
  sortOrder,
  inAppOnly,
}: {
  viewer: NotificationViewer;
  page: number;
  pageSize: number;
  search?: string | null;
  province?: string | null;
  type?: string | null;
  channel?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  sortField: string;
  sortOrder: "asc" | "desc";
  inAppOnly?: boolean;
}): Promise<NotificationLogPageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(10, pageSize));
  const skip = (safePage - 1) * safePageSize;
  const where = buildNotificationLogWhere({
    viewer,
    search,
    province,
    type,
    channel,
    status,
    from,
    to,
    inAppOnly,
  });
  const orderBy = buildNotificationLogOrderBy(sortField, sortOrder);

  return dbCache.get(
    `notificationLogs:page:${JSON.stringify({
      viewerId: viewer.id,
      viewerRole: viewer.role,
      viewerProvince: viewer.province ?? null,
      viewerEmail: viewer.email ?? null,
      page: safePage,
      pageSize: safePageSize,
      search: search || null,
      province: province || null,
      type: type || null,
      channel: channel || null,
      status: status || null,
      from: from || null,
      to: to || null,
      sortField,
      sortOrder,
      inAppOnly: Boolean(inAppOnly),
    })}`,
    async () => {
      const [notifications, total] = await Promise.all([
        runNotificationLogQuery("page.findMany", () =>
          prisma.notificationLog.findMany({
            where,
            orderBy,
            skip,
            take: safePageSize,
            include: {
              project: {
                select: { cestCode: true, title: true, province: true },
              },
            },
          }),
        ),
        runNotificationLogQuery("page.count", () =>
          prisma.notificationLog.count({ where }),
        ),
      ]);

      return {
        notifications: notifications.map(serializeNotification),
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      };
    },
    NOTIFICATION_LOG_PAGE_TTL,
  );
}

export async function getNotificationLogStats({
  viewer,
  search,
  province,
  type,
  channel,
  status,
  from,
  to,
  inAppOnly,
}: {
  viewer: NotificationViewer;
  search?: string | null;
  province?: string | null;
  type?: string | null;
  channel?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  inAppOnly?: boolean;
}): Promise<NotificationLogStats> {
  const where = buildNotificationLogWhere({
    viewer,
    search,
    province,
    type,
    channel,
    status,
    from,
    to,
    inAppOnly,
  });

  return dbCache.get(
    `notificationLogs:stats:${JSON.stringify({
      viewerId: viewer.id,
      viewerRole: viewer.role,
      viewerProvince: viewer.province ?? null,
      viewerEmail: viewer.email ?? null,
      search: search || null,
      province: province || null,
      type: type || null,
      channel: channel || null,
      status: status || null,
      from: from || null,
      to: to || null,
      inAppOnly: Boolean(inAppOnly),
    })}`,
    async () => {
      const [totalCount, sentDeliveredCount, failedBouncedCount, emailCount] =
        await Promise.all([
          runNotificationLogQuery("stats.totalCount", () =>
            prisma.notificationLog.count({ where }),
          ),
          runNotificationLogQuery("stats.sentDeliveredCount", () =>
            prisma.notificationLog.count({
              where: {
                AND: [
                  where,
                  { status: { in: ["sent", "delivered", "partial"] } },
                ],
              },
            }),
          ),
          runNotificationLogQuery("stats.failedBouncedCount", () =>
            prisma.notificationLog.count({
              where: {
                AND: [where, { status: { in: ["failed", "bounced"] } }],
              },
            }),
          ),
          runNotificationLogQuery("stats.emailCount", () =>
            prisma.notificationLog.count({
              where: {
                AND: [where, { channel: "EMAIL" }],
              },
            }),
          ),
        ]);

      return {
        totalCount,
        sentDeliveredCount,
        failedBouncedCount,
        emailCount,
      };
    },
    NOTIFICATION_LOG_STATS_TTL,
  );
}

export async function getNotificationLogExportData({
  viewer,
  search,
  province,
  type,
  channel,
  status,
  from,
  to,
  sortField,
  sortOrder,
  maxRows,
}: {
  viewer: NotificationViewer;
  search?: string | null;
  province?: string | null;
  type?: string | null;
  channel?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  sortField?: string;
  sortOrder?: "asc" | "desc";
  maxRows?: number;
}): Promise<NotificationLogListItem[]> {
  const effectiveSortField = sortField || "sentAt";
  const effectiveSortOrder = sortOrder === "asc" ? "asc" : "desc";
  const safeMaxRows =
    typeof maxRows === "number" && maxRows > 0 ? Math.floor(maxRows) : null;
  const where = buildNotificationLogWhere({
    viewer,
    search,
    province,
    type,
    channel,
    status,
    from,
    to,
  });
  const orderBy = buildNotificationLogOrderBy(
    effectiveSortField,
    effectiveSortOrder,
  );

  return dbCache.get(
    `notificationLogs:export:${JSON.stringify({
      viewerId: viewer.id,
      viewerRole: viewer.role,
      viewerProvince: viewer.province ?? null,
      viewerEmail: viewer.email ?? null,
      search: search || null,
      province: province || null,
      type: type || null,
      channel: channel || null,
      status: status || null,
      from: from || null,
      to: to || null,
      sortField: effectiveSortField,
      sortOrder: effectiveSortOrder,
      maxRows: safeMaxRows,
    })}`,
    async () => {
      const notifications = await prisma.notificationLog.findMany({
        where,
        orderBy,
        ...(safeMaxRows ? { take: safeMaxRows + 1 } : {}),
        include: {
          project: {
            select: { cestCode: true, title: true, province: true },
          },
        },
      });

      return notifications.map(serializeNotification);
    },
    NOTIFICATION_LOG_PAGE_TTL,
  );
}
