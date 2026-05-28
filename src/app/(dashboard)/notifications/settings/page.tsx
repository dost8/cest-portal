/** Settings Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { NotificationSettingsClient } from "@/components/notifications/notification-settings-enhanced";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import { logger } from "@/lib/logger";
import {
  getNotificationRulePageData,
  getNotificationRuleStats,
  type NotificationRulePageData,
  type NotificationRuleStats,
} from "@/lib/notification-rule-data";
import { ensureRecommendedNotificationRules } from "@/lib/recommended-notification-rules";

export const metadata = {
  title: "Reminder Settings",
};

export default async function NotificationSettingsPage() {
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE))
    redirect("/403");

  let pageData: NotificationRulePageData = {
    rules: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  };
  let stats: NotificationRuleStats = {
    totalRules: 0,
    enabledRules: 0,
    disabledRules: 0,
    escalationRules: 0,
  };

  try {
    await ensureRecommendedNotificationRules();

    [pageData, stats] = await Promise.all([
      getNotificationRulePageData({
        page: 1,
        pageSize: 10,
        sortField: "name",
        sortOrder: "asc",
      }),
      getNotificationRuleStats(),
    ]);
  } catch (error) {
    if (!isDatabaseConnectionError(error)) {
      throw error;
    }

    logger.warn(
      "Notification settings loaded without database-backed rule data",
      getDatabaseErrorLogContext(error),
    );
  }

  return (
    <NotificationSettingsClient
      initialRules={pageData.rules}
      initialPagination={{
        total: pageData.total,
        page: pageData.page,
        pageSize: pageData.pageSize,
        totalPages: pageData.totalPages,
      }}
      initialStats={stats}
    />
  );
}
