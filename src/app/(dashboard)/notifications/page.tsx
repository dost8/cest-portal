/** Notifications Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { NotificationLogClient } from "@/components/notifications/notification-log-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  getNotificationLogPageData,
  getNotificationLogStats,
} from "@/lib/notification-log-data";

interface SearchParams {
  page?: string;
  pageSize?: string;
  search?: string;
  province?: string;
  type?: string;
  channel?: string;
  status?: string;
  from?: string;
  to?: string;
  sort?: string;
  order?: string;
}

export const metadata = {
  title: "Notifications",
};

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    redirect("/403");
  }
  const resolvedSearchParams = await searchParams;

  const page = Math.max(1, parseInt(resolvedSearchParams.page || "1"));
  const pageSize = Math.min(
    100,
    Math.max(10, parseInt(resolvedSearchParams.pageSize || "10")),
  );
  const viewer = {
    id: session.user.id,
    role: session.user.role,
    province: session.user.province ?? null,
    email: session.user.email ?? null,
  };
  const pageData = await getNotificationLogPageData({
    viewer: {
      id: viewer.id,
      role: viewer.role,
      province: viewer.province,
      email: viewer.email,
    },
    page,
    pageSize,
    search: resolvedSearchParams.search,
    province: resolvedSearchParams.province,
    type: resolvedSearchParams.type,
    channel: resolvedSearchParams.channel,
    status: resolvedSearchParams.status,
    from: resolvedSearchParams.from,
    to: resolvedSearchParams.to,
    sortField: resolvedSearchParams.sort || "sentAt",
    sortOrder: resolvedSearchParams.order === "asc" ? "asc" : "desc",
  });
  const stats = await getNotificationLogStats({
    viewer: {
      id: viewer.id,
      role: viewer.role,
      province: viewer.province,
      email: viewer.email,
    },
    search: resolvedSearchParams.search,
    province: resolvedSearchParams.province,
    type: resolvedSearchParams.type,
    channel: resolvedSearchParams.channel,
    status: resolvedSearchParams.status,
    from: resolvedSearchParams.from,
    to: resolvedSearchParams.to,
  });

  return (
    <NotificationLogClient
      initialNotifications={pageData.notifications}
      initialPagination={{
        total: pageData.total,
        page: pageData.page,
        pageSize: pageData.pageSize,
        totalPages: pageData.totalPages,
      }}
      initialStats={stats}
      initialFilters={
        resolvedSearchParams as Record<string, string | undefined>
      }
    />
  );
}
