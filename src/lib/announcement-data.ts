import {
  getAnnouncementAttachmentPath,
  parseAnnouncementChannels,
} from "@/lib/announcement-delivery";
import { prisma } from "@/lib/prisma";

const LEGACY_DELIVERY_LOG_SCAN_LIMIT = 500;

export interface AnnouncementListItem {
  id: string;
  title: string;
  content: string;
  attachmentName: string | null;
  attachmentUrl: string | null;
  channels: string[];
  status: string;
  delivery: { channel: string; status: string }[];
  createdByName: string;
  createdAt: string;
}

export interface AnnouncementPageData {
  announcements: AnnouncementListItem[];
  totalCount: number;
  publishedCount: number;
  draftCount: number;
  archivedCount: number;
  onDashboardCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface AnnouncementExportItem {
  id: string;
  title: string;
  content: string;
  attachmentName: string | null;
  channels: string[];
  status: string;
  delivery: { channel: string; status: string }[];
  createdByName: string;
  createdAt: string;
}

export function buildAnnouncementWhere({
  search,
  status,
  channel,
}: {
  search?: string | null;
  status?: string | null;
  channel?: string | null;
}) {
  const filters: Record<string, unknown>[] = [];

  if (search) {
    filters.push({
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { content: { contains: search, mode: "insensitive" } },
        { createdByName: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  if (status) {
    filters.push({ status });
  }

  if (channel) {
    filters.push({ channels: { contains: channel } });
  }

  if (filters.length === 0) return {};
  if (filters.length === 1) return filters[0];
  return { AND: filters };
}

export async function getAnnouncementDeliveryByAnnouncement(
  announcementIds: string[],
): Promise<Map<string, { channel: string; status: string }[]>> {
  if (announcementIds.length === 0) {
    return new Map();
  }

  const deliveryByAnnouncement = new Map<
    string,
    { channel: string; status: string }[]
  >();
  const seenDeliveryKeys = new Set<string>();
  const idSet = new Set(announcementIds);

  const applyLog = (log: {
    ruleId: string | null;
    channel: string;
    status: string;
    metadata: string | null;
  }) => {
    let announcementId = log.ruleId;

    if (!announcementId || !idSet.has(announcementId)) {
      try {
        const metadata = JSON.parse(log.metadata || "{}");
        announcementId =
          typeof metadata?.announcementId === "string"
            ? metadata.announcementId
            : null;
      } catch {
        announcementId = null;
      }
    }

    if (!announcementId || !idSet.has(announcementId)) {
      return;
    }

    const deliveryKey = `${announcementId}:${log.channel}`;
    if (seenDeliveryKeys.has(deliveryKey)) {
      return;
    }

    const list = deliveryByAnnouncement.get(announcementId) || [];
    list.push({ channel: log.channel, status: log.status });
    deliveryByAnnouncement.set(announcementId, list);
    seenDeliveryKeys.add(deliveryKey);
  };

  const indexedLogs = await prisma.notificationLog.findMany({
    where: {
      triggerType: "ANNOUNCEMENT",
      ruleId: { in: announcementIds },
    },
    select: {
      ruleId: true,
      channel: true,
      status: true,
      metadata: true,
    },
    orderBy: { sentAt: "desc" },
  });

  indexedLogs.forEach(applyLog);

  const unresolvedAnnouncementIds = announcementIds.filter((announcementId) => {
    const deliveries = deliveryByAnnouncement.get(announcementId);
    return !deliveries || deliveries.length < 2;
  });

  if (unresolvedAnnouncementIds.length > 0) {
    const legacyLogs = await prisma.notificationLog.findMany({
      where: {
        triggerType: "ANNOUNCEMENT",
        ruleId: null,
        OR: unresolvedAnnouncementIds.map((announcementId) => ({
          metadata: { contains: `"announcementId":"${announcementId}"` },
        })),
      },
      select: {
        ruleId: true,
        channel: true,
        status: true,
        metadata: true,
      },
      orderBy: { sentAt: "desc" },
      take: LEGACY_DELIVERY_LOG_SCAN_LIMIT,
    });

    legacyLogs.forEach(applyLog);
  }

  return deliveryByAnnouncement;
}

export async function getAnnouncementPageData({
  page,
  pageSize,
  search,
  status,
  channel,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search?: string | null;
  status?: string | null;
  channel?: string | null;
  sortField: string;
  sortOrder: "asc" | "desc";
}): Promise<AnnouncementPageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(25, Math.max(1, pageSize));
  const where = buildAnnouncementWhere({ search, status, channel });
  const skip = (safePage - 1) * safePageSize;
  const [
    rows,
    totalCount,
    publishedCount,
    draftCount,
    archivedCount,
    onDashboardCount,
  ] = await Promise.all([
    prisma.announcement.findMany({
      where: where as any,
      orderBy: { [sortField]: sortOrder },
      skip,
      take: safePageSize,
      select: {
        id: true,
        title: true,
        content: true,
        attachmentName: true,
        attachmentUrl: true,
        channels: true,
        status: true,
        createdByName: true,
        createdAt: true,
      },
    }),
    prisma.announcement.count({ where: where as any }),
    prisma.announcement.count({
      where: { AND: [where as any, { status: "PUBLISHED" }] },
    }),
    prisma.announcement.count({
      where: { AND: [where as any, { status: "DRAFT" }] },
    }),
    prisma.announcement.count({
      where: { AND: [where as any, { status: "ARCHIVED" }] },
    }),
    prisma.announcement.count({
      where: {
        AND: [
          where as any,
          { status: "PUBLISHED", channels: { contains: "IN_APP" } },
        ],
      },
    }),
  ]);

  const deliveryByAnnouncement = await getAnnouncementDeliveryByAnnouncement(
    rows.map((row) => row.id),
  );

  return {
    announcements: rows.map((announcement) => ({
      ...announcement,
      attachmentUrl: announcement.attachmentUrl
        ? getAnnouncementAttachmentPath(announcement.id)
        : null,
      channels: parseAnnouncementChannels(announcement.channels),
      delivery: deliveryByAnnouncement.get(announcement.id) || [],
      createdAt: announcement.createdAt.toISOString(),
    })),
    totalCount,
    publishedCount,
    draftCount,
    archivedCount,
    onDashboardCount,
    totalPages: Math.max(1, Math.ceil(totalCount / safePageSize)),
    currentPage: safePage,
    pageSize: safePageSize,
  };
}

export async function getAnnouncementExportData({
  search,
  status,
  channel,
}: {
  search?: string | null;
  status?: string | null;
  channel?: string | null;
}): Promise<AnnouncementExportItem[]> {
  const where = buildAnnouncementWhere({ search, status, channel });

  const rows = await prisma.announcement.findMany({
    where: where as any,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      content: true,
      attachmentName: true,
      channels: true,
      status: true,
      createdByName: true,
      createdAt: true,
    },
  });

  const deliveryByAnnouncement = await getAnnouncementDeliveryByAnnouncement(
    rows.map((row) => row.id),
  );

  return rows.map((announcement) => ({
    id: announcement.id,
    title: announcement.title,
    content: announcement.content,
    attachmentName: announcement.attachmentName,
    channels: parseAnnouncementChannels(announcement.channels),
    status: announcement.status,
    delivery: deliveryByAnnouncement.get(announcement.id) || [],
    createdByName: announcement.createdByName,
    createdAt: announcement.createdAt.toISOString(),
  }));
}
