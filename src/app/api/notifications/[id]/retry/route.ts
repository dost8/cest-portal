import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { invalidateNotificationLogCache } from "@/lib/db-cache";
import { retryNotificationDelivery } from "@/lib/notification-retry";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const notificationId = sanitizeId(params.id);
  if (!notificationId)
    return noStoreMutationJson(
      { error: "Invalid notification id" },
      { status: 400 },
    );

  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(
      session.user as any,
      Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    )
  ) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before retrying notifications.",
  );
  if (freshSessionError) return freshSessionError;

  const result = await retryNotificationDelivery(notificationId);
  if (!result.ok) {
    return noStoreMutationJson(
      { error: result.error },
      { status: result.status },
    );
  }

  invalidateNotificationLogCache();
  await logSensitiveMutation(
    req,
    session as any,
    "NOTIFICATION_LOG_RETRY",
    "notification-log",
    notificationId,
  );

  return noStoreMutationJson(result.notification);
}
