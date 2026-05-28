import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { invalidateNotificationRuleCache } from "@/lib/db-cache";
import {
  validNotificationCategories,
  validNotificationPriorities,
} from "@/lib/notification-rule-config";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

const MAX_BULK_RULE_IDS = 100;
const VALID_BULK_OPERATIONS = new Set([
  "enable",
  "disable",
  "delete",
  "updateCategory",
  "updatePriority",
]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before bulk-changing notification rules.",
  );
  if (freshSessionError) return freshSessionError;

  const body = await req.json().catch(() => null);
  const operation = typeof body?.operation === "string" ? body.operation : "";
  const rawRuleIds: unknown[] = Array.isArray(body?.ruleIds)
    ? body.ruleIds
    : [];
  if (rawRuleIds.length > MAX_BULK_RULE_IDS) {
    return noStoreMutationJson(
      {
        message: `Bulk notification rule operations are limited to ${MAX_BULK_RULE_IDS} rules.`,
      },
      { status: 400 },
    );
  }
  const ruleIds = Array.from(
    new Set(
      rawRuleIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => sanitizeId(id))
        .filter(Boolean),
    ),
  );
  const data =
    body?.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : {};

  if (!VALID_BULK_OPERATIONS.has(operation) || ruleIds.length === 0) {
    return noStoreMutationJson({ message: "Invalid request" }, { status: 400 });
  }

  try {
    let result;

    switch (operation) {
      case "enable":
        result = await prisma.notificationRule.updateMany({
          where: { id: { in: ruleIds } },
          data: { enabled: true, updatedBy: session.user.id },
        });
        break;

      case "disable":
        result = await prisma.notificationRule.updateMany({
          where: { id: { in: ruleIds } },
          data: { enabled: false, updatedBy: session.user.id },
        });
        break;

      case "delete":
        result = await prisma.notificationRule.deleteMany({
          where: { id: { in: ruleIds } },
        });
        break;

      case "updateCategory": {
        const category = sanitizeString(
          typeof data.category === "string" ? data.category : "",
          40,
        );
        if (!validNotificationCategories.has(category)) {
          return noStoreMutationJson(
            { message: "Category is required" },
            { status: 400 },
          );
        }
        result = await prisma.notificationRule.updateMany({
          where: { id: { in: ruleIds } },
          data: { category, updatedBy: session.user.id },
        });
        break;
      }

      case "updatePriority": {
        const priority = sanitizeString(
          typeof data.priority === "string" ? data.priority : "",
          20,
        );
        if (!validNotificationPriorities.has(priority)) {
          return noStoreMutationJson(
            { message: "Priority is required" },
            { status: 400 },
          );
        }
        result = await prisma.notificationRule.updateMany({
          where: { id: { in: ruleIds } },
          data: { priority, updatedBy: session.user.id },
        });
        break;
      }

      default:
        return noStoreMutationJson(
          { message: "Invalid operation" },
          { status: 400 },
        );
    }

    invalidateNotificationRuleCache();
    await logSensitiveMutation(
      req,
      session as any,
      `NOTIFICATION_RULE_BULK_${operation.toUpperCase()}`,
      "notification-rule",
      null,
      {
        count: result.count,
        ruleIds,
        data,
      },
    );

    return noStoreMutationJson({
      message: `Bulk ${operation} completed successfully`,
      count: result.count,
    });
  } catch {
    return noStoreMutationJson(
      { message: "Bulk operation failed" },
      { status: 500 },
    );
  }
}
