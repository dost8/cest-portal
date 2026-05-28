import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { invalidateNotificationLogCache } from "@/lib/db-cache";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

const MAX_BULK_NOTIFICATION_DELETE = 100;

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
    "Please sign in again before deleting notifications.",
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

    if (ids.length > MAX_BULK_NOTIFICATION_DELETE) {
      return noStoreMutationJson(
        {
          message: `Bulk notification deletion is limited to ${MAX_BULK_NOTIFICATION_DELETE} items.`,
        },
        { status: 400 },
      );
    }

    // Filter out null/undefined values to prevent Prisma validation errors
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

    // Soft delete notifications by updating their status
    const result = await prisma.notificationLog.updateMany({
      where: {
        id: { in: validIds },
      },
      data: {
        status: "deleted",
        errorMsg: "Bulk deleted by admin",
      },
    });

    invalidateNotificationLogCache();
    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_LOG_BULK_DELETE",
      "notification-log",
      null,
      {
        count: result.count,
        notificationIds: validIds,
      },
    );

    return noStoreMutationJson({
      message: `${result.count} notifications deleted`,
      deleted: result.count,
    });
  } catch (error) {
    logger.error("Bulk delete failed:", error);
    return noStoreMutationJson(
      { message: "Bulk delete failed" },
      { status: 500 },
    );
  }
}
