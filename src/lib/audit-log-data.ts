import { prisma } from "@/lib/prisma";

export interface AuditLogListItem {
  id: string;
  action: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedAt: string;
  user: {
    name: string;
    email: string;
    role: string;
  };
  project?: {
    cestCode: string;
    title: string;
  } | null;
  resourceType: string;
  resourceId: string;
}

export interface AuditLogPageData {
  logs: AuditLogListItem[];
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export async function getAuditLogPageData({
  page,
  pageSize,
}: {
  page: number;
  pageSize: number;
}): Promise<AuditLogPageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(25, pageSize));
  const skip = (safePage - 1) * safePageSize;

  const [logs, totalCount] = await Promise.all([
    prisma.auditLog.findMany({
      take: safePageSize,
      skip,
      orderBy: {
        changedAt: "desc",
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
            role: true,
          },
        },
        project: {
          select: {
            cestCode: true,
            title: true,
          },
        },
      },
    }),
    prisma.auditLog.count(),
  ]);

  return {
    logs: logs.map((log) => ({
      ...log,
      changedAt: log.changedAt.toISOString(),
    })),
    currentPage: safePage,
    pageSize: safePageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / safePageSize)),
  };
}
