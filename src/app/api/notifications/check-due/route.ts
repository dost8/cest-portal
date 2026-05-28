import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { processProjectNotifications } from "@/lib/project-notification-runner";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { hasRecentActiveAppSession } from "@/lib/session-auth";
import { validateCronBearerSecret } from "@/lib/cron-security";
import { noStoreMutationJson } from "@/lib/mutation-security";

async function canRunNotificationCheck(request: NextRequest) {
  if (await validateCronBearerSecret(request)) {
    return true;
  }

  const session = await auth();
  if (!session?.user) return false;
  if (
    !hasPermission(
      session.user as any,
      Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    )
  )
    return false;

  return hasRecentActiveAppSession(request, session);
}

export async function POST(request: NextRequest) {
  try {
    if (!(await canRunNotificationCheck(request))) {
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await processProjectNotifications();

    return noStoreMutationJson({
      success: true,
      notificationsCreated: result.createdNotifications,
      processedProjects: result.processedProjects,
      sent: result.sent,
      failed: result.failed,
    });
  } catch (error) {
    logger.error("Notification check error:", error);
    return noStoreMutationJson(
      { error: "Failed to check notifications" },
      { status: 500 },
    );
  }
}
