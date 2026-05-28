import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { invalidateNotificationLogCache } from "@/lib/db-cache";
import { retryNotificationDelivery } from "@/lib/notification-retry";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

const MAX_BULK_RETRY = 100;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(
      session.user as any,
      Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    )
  ) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before retrying notifications.",
  );
  if (freshSessionError) return freshSessionError;

  try {
    const { ids } = await req.json();

    if (!Array.isArray(ids) || ids.length === 0) {
      return noStoreMutationJson(
        { message: "Invalid notification IDs" },
        { status: 400 },
      );
    }

    if (ids.length > MAX_BULK_RETRY) {
      return noStoreMutationJson(
        {
          message: `Bulk retry is limited to ${MAX_BULK_RETRY} notifications.`,
        },
        { status: 400 },
      );
    }

    const validIds = Array.from(
      new Set(
        ids
          .filter((id): id is string => typeof id === "string")
          .map((id) => sanitizeId(id))
          .filter(Boolean),
      ),
    );
    if (validIds.length === 0) {
      return noStoreMutationJson(
        { message: "No valid notification IDs provided" },
        { status: 400 },
      );
    }

    const candidates = await prisma.notificationLog.findMany({
      where: {
        id: { in: validIds },
        status: { in: ["failed", "bounced"] },
      },
      select: { id: true },
    });

    const results = [];
    for (const notification of candidates) {
      results.push(await retryNotificationDelivery(notification.id));
    }
    const retried = results.filter((result) => result.ok).length;
    const failed = results.filter((result) => !result.ok).length;
    const skipped = ids.length - candidates.length;

    invalidateNotificationLogCache();
    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_LOG_BULK_RETRY",
      "notification-log",
      null,
      {
        requested: validIds.length,
        retried,
        failed,
        skipped,
        notificationIds: validIds,
      },
    );

    return noStoreMutationJson({
      message: `${retried} notifications retried${skipped > 0 ? `, ${skipped} skipped` : ""}`,
      retried,
      failed,
      skipped,
    });
  } catch (error) {
    logger.error("Bulk retry failed:", error);
    return noStoreMutationJson(
      { message: "Bulk retry failed" },
      { status: 500 },
    );
  }
}
