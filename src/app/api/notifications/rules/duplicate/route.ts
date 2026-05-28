import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { invalidateNotificationRuleCache } from "@/lib/db-cache";
import { serializeNotificationRule } from "@/lib/notification-rule-data";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }

    const freshSessionError = await requireRecentMutationSession(
      request,
      session as any,
      "Please sign in again before duplicating notification rules.",
    );
    if (freshSessionError) return freshSessionError;

    const body = await request.json().catch(() => null);
    const id = sanitizeId(typeof body?.id === "string" ? body.id : "");
    if (!id) {
      return noStoreMutationJson(
        { error: "Rule ID is required" },
        { status: 400 },
      );
    }

    // Find the original rule with escalations
    const original = await prisma.notificationRule.findUnique({
      where: { id },
      include: {
        escalations: true,
      },
    });

    if (!original) {
      return noStoreMutationJson({ error: "Rule not found" }, { status: 404 });
    }

    // Create a duplicate with "(Copy)" appended to the name
    // triggerType must be unique, so we append a suffix
    const uniqueTrigger = `${original.triggerType}_copy_${Date.now()}`;

    const duplicate = await prisma.notificationRule.create({
      data: {
        name:
          sanitizeString(`${original.name} (Copy)`, 160) ||
          `${original.triggerType} Copy`,
        description: original.description,
        triggerType: uniqueTrigger,
        category: original.category,
        emailEnabled: original.emailEnabled,
        inAppEnabled: original.inAppEnabled,
        leadDays: original.leadDays,
        customLeadDays: original.customLeadDays,
        conditions: original.conditions,
        enabled: false, // Disabled by default for duplicates
        escalateTo: original.escalateTo,
        escalateEmail: original.escalateEmail,
        escalateMobile: original.escalateMobile,
        isTemplate: original.isTemplate,
        priority: original.priority,
        scheduleStart: original.scheduleStart,
        scheduleEnd: original.scheduleEnd,
        weekdaysOnly: original.weekdaysOnly,
        timezone: original.timezone,
        minIntervalHours: original.minIntervalHours,
        maxDailyNotifications: original.maxDailyNotifications,
        escalationLevel: original.escalationLevel,
        maxEscalationLevels: original.maxEscalationLevels,
        emailTemplateId: original.emailTemplateId,
        escalations: {
          create: original.escalations.map((e) => ({
            level: e.level,
            triggerType: uniqueTrigger,
            delayHours: e.delayHours,
            escalateTo: e.escalateTo,
            escalateEmail: e.escalateEmail,
            escalateMobile: e.escalateMobile,
            emailEnabled: e.emailEnabled,
            conditions: e.conditions,
          })),
        },
      },
      include: {
        escalations: true,
        _count: {
          select: {
            escalations: true,
          },
        },
      },
    });

    invalidateNotificationRuleCache();
    await logSensitiveMutation(
      request,
      session as any,
      "NOTIFICATION_RULE_DUPLICATE",
      "notification-rule",
      duplicate.id,
      {
        sourceRuleId: original.id,
        sourceTriggerType: original.triggerType,
        triggerType: duplicate.triggerType,
      },
    );

    return noStoreMutationJson({
      message: "Rule duplicated successfully",
      rule: serializeNotificationRule(duplicate),
    });
  } catch (error) {
    logger.error("Duplicate rule error:", error);
    return noStoreMutationJson(
      { error: "Failed to duplicate rule" },
      { status: 500 },
    );
  }
}
