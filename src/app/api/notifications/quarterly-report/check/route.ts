import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { checkAndSendQuarterlyReportNotifications } from "@/lib/quarterly-report-notifications";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { hasRecentActiveAppSession } from "@/lib/session-auth";
import { validateCronBearerSecret } from "@/lib/cron-security";
import { noStoreMutationJson } from "@/lib/mutation-security";

export async function POST(request: NextRequest) {
  // Allow either authenticated admin or cron secret
  const isCron = await validateCronBearerSecret(request);

  if (!isCron) {
    const session = await auth();
    if (!session)
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }
    if (!(await hasRecentActiveAppSession(request, session))) {
      return noStoreMutationJson(
        {
          error:
            "Please sign in again before running quarterly report notifications.",
        },
        { status: 401 },
      );
    }
  }

  try {
    const result = await checkAndSendQuarterlyReportNotifications();

    return noStoreMutationJson(result, {
      status: result.success ? 200 : 500,
    });
  } catch (error) {
    logger.error("Error in quarterly report notification check:", error);
    return noStoreMutationJson(
      {
        success: false,
        message: "Internal server error",
        sent: 0,
      },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  const isCron = await validateCronBearerSecret(request);
  if (!isCron) {
    return noStoreMutationJson(
      { error: "Method not allowed" },
      { status: 405 },
    );
  }

  return POST(request);
}
