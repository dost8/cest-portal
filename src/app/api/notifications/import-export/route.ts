import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  validNotificationCategories as validCategories,
  validNotificationPriorities as validPriorities,
  validateNotificationRuleInput,
} from "@/lib/notification-rule-config";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeEmail, sanitizeString } from "@/lib/sanitize";
import { exportHeaders } from "@/lib/export-security";

const MAX_NOTIFICATION_RULE_JSON_IMPORT = 100;
const MAX_NOTIFICATION_RULE_ESCALATIONS = 10;
const MAX_NOTIFICATION_RULE_JSON_STRING_LENGTH = 5_000;

function normalizeLeadDays(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 0 && item <= 3660),
    ),
  ).slice(0, 20);
}

function normalizeConditions(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const serialized = JSON.stringify(value);
  if (serialized.length > MAX_NOTIFICATION_RULE_JSON_STRING_LENGTH) {
    throw new Error("Conditions payload is too large");
  }
  return value;
}

function normalizeEscalations(value: unknown[], triggerType: string) {
  if (value.length > MAX_NOTIFICATION_RULE_ESCALATIONS) {
    throw new Error(
      `Escalations can contain at most ${MAX_NOTIFICATION_RULE_ESCALATIONS} levels`,
    );
  }

  return value.map((esc: any, index: number) => ({
    level: Number.isInteger(Number(esc?.level)) ? Number(esc.level) : index + 1,
    triggerType,
    delayHours: Number.isInteger(Number(esc?.delayHours))
      ? Number(esc.delayHours)
      : 24,
    escalateTo:
      sanitizeString(
        typeof esc?.escalateTo === "string" ? esc.escalateTo : "",
        120,
      ) || null,
    escalateEmail:
      sanitizeEmail(
        typeof esc?.escalateEmail === "string" ? esc.escalateEmail : "",
      ) || null,
    escalateMobile:
      sanitizeString(
        typeof esc?.escalateMobile === "string" ? esc.escalateMobile : "",
        32,
      ) || null,
    emailEnabled:
      typeof esc?.emailEnabled === "boolean" ? esc.emailEnabled : true,
    conditions: JSON.stringify(normalizeConditions(esc?.conditions || {})),
  }));
}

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
    "Please sign in again before exporting notification rules.",
  );
  if (freshSessionError) return freshSessionError;

  try {
    const rules = (await (prisma as any).notificationRule.findMany({
      include: {
        escalations: true,
      },
      orderBy: { createdAt: "desc" },
    })) as any[];

    const exportData = {
      version: "1.0",
      exportedAt: new Date().toISOString(),
      exportedBy: session.user.id,
      rules: rules.map((rule: any) => ({
        id: rule.id,
        triggerType: rule.triggerType,
        name: rule.name || "",
        description: rule.description || "",
        enabled: rule.enabled,
        leadDays: JSON.parse(rule.leadDays || "[]"),
        customLeadDays: JSON.parse(rule.customLeadDays || "[]"),
        emailEnabled: rule.emailEnabled,
        inAppEnabled: rule.inAppEnabled,
        scheduleStart: rule.scheduleStart,
        scheduleEnd: rule.scheduleEnd,
        weekdaysOnly: rule.weekdaysOnly,
        timezone: rule.timezone,
        minIntervalHours: rule.minIntervalHours,
        maxDailyNotifications: rule.maxDailyNotifications,
        escalateTo: rule.escalateTo,
        escalateEmail: rule.escalateEmail,
        escalateMobile: rule.escalateMobile,
        escalationLevel: rule.escalationLevel,
        maxEscalationLevels: rule.maxEscalationLevels,
        conditions: JSON.parse(rule.conditions || "{}"),
        category: rule.category,
        priority: rule.priority,
        isTemplate: rule.isTemplate,
        templateUses: rule.templateUses,
        escalations:
          rule.escalations?.map((esc: any) => ({
            level: esc.level,
            triggerType: esc.triggerType,
            delayHours: esc.delayHours,
            escalateTo: esc.escalateTo,
            escalateEmail: esc.escalateEmail,
            escalateMobile: esc.escalateMobile,
            emailEnabled: esc.emailEnabled,
            conditions: JSON.parse(esc.conditions || "{}"),
          })) || [],
        createdAt: rule.createdAt,
        updatedAt: rule.updatedAt,
      })),
    };

    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_RULE_EXPORT",
      "notification-rule",
      null,
      {
        count: rules.length,
      },
    );

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: exportHeaders(
        "application/json",
        `notification-rules-${new Date().toISOString().split("T")[0]}.json`,
      ),
    });
  } catch {
    return noStoreMutationJson({ message: "Export failed" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before importing notification rules.",
  );
  if (freshSessionError) return freshSessionError;

  try {
    const importData = await req.json().catch(() => null);

    if (!importData?.version || !Array.isArray(importData.rules)) {
      return noStoreMutationJson(
        {
          message:
            "Invalid import file format. Must include version and rules array.",
        },
        { status: 400 },
      );
    }

    if (importData.rules.length > MAX_NOTIFICATION_RULE_JSON_IMPORT) {
      return noStoreMutationJson(
        {
          message: `Maximum ${MAX_NOTIFICATION_RULE_JSON_IMPORT} rules per import`,
        },
        { status: 400 },
      );
    }

    for (const rule of importData.rules) {
      const validation = validateNotificationRuleInput({
        triggerType: rule.triggerType,
        timezone: rule.timezone,
      });
      if (!validation.ok) {
        return noStoreMutationJson(
          { message: validation.message },
          { status: 400 },
        );
      }
      if (rule.priority && !validPriorities.has(rule.priority)) {
        return noStoreMutationJson(
          {
            message: `Invalid priority '${rule.priority}' for rule '${rule.triggerType}'`,
          },
          { status: 400 },
        );
      }
      if (rule.category && !validCategories.has(rule.category)) {
        return noStoreMutationJson(
          {
            message: `Invalid category '${rule.category}' for rule '${rule.triggerType}'`,
          },
          { status: 400 },
        );
      }
    }

    const results = {
      imported: 0,
      skipped: 0,
      errors: [] as string[],
    };

    for (const ruleData of importData.rules) {
      try {
        const validation = validateNotificationRuleInput({
          triggerType: ruleData.triggerType,
          timezone: ruleData.timezone,
        });
        if (!validation.ok) {
          throw new Error(validation.message);
        }

        // Avoid duplicate trigger rules.
        const existing = await prisma.notificationRule.findUnique({
          where: { triggerType: validation.triggerType },
        });

        if (existing) {
          results.skipped++;
          results.errors.push(
            `Rule with trigger type "${validation.triggerType}" already exists`,
          );
          continue;
        }

        const rule = await prisma.notificationRule.create({
          data: {
            triggerType: validation.triggerType,
            name: sanitizeString(
              typeof ruleData.name === "string" ? ruleData.name : "",
              160,
            ),
            description: sanitizeString(
              typeof ruleData.description === "string"
                ? ruleData.description
                : "",
              1_000,
            ),
            enabled: ruleData.enabled ?? true,
            leadDays: JSON.stringify(normalizeLeadDays(ruleData.leadDays)),
            customLeadDays: JSON.stringify(
              normalizeLeadDays(ruleData.customLeadDays),
            ),
            emailEnabled: ruleData.emailEnabled ?? true,
            inAppEnabled: ruleData.inAppEnabled ?? true,
            scheduleStart:
              sanitizeString(
                typeof ruleData.scheduleStart === "string"
                  ? ruleData.scheduleStart
                  : "",
                5,
              ) || null,
            scheduleEnd:
              sanitizeString(
                typeof ruleData.scheduleEnd === "string"
                  ? ruleData.scheduleEnd
                  : "",
                5,
              ) || null,
            weekdaysOnly: ruleData.weekdaysOnly ?? true,
            timezone: validation.timezone,
            minIntervalHours: ruleData.minIntervalHours,
            maxDailyNotifications: ruleData.maxDailyNotifications,
            escalateTo:
              sanitizeString(
                typeof ruleData.escalateTo === "string"
                  ? ruleData.escalateTo
                  : "",
                120,
              ) || null,
            escalateEmail:
              sanitizeEmail(
                typeof ruleData.escalateEmail === "string"
                  ? ruleData.escalateEmail
                  : "",
              ) || null,
            escalateMobile:
              sanitizeString(
                typeof ruleData.escalateMobile === "string"
                  ? ruleData.escalateMobile
                  : "",
                32,
              ) || null,
            escalationLevel: ruleData.escalationLevel ?? 1,
            maxEscalationLevels: ruleData.maxEscalationLevels ?? 3,
            conditions: JSON.stringify(
              normalizeConditions(ruleData.conditions || {}),
            ),
            category: ruleData.category,
            priority: ruleData.priority ?? "medium",
            isTemplate: ruleData.isTemplate ?? false,
            templateUses: ruleData.templateUses ?? 0,
            createdBy: session.user.id,
            updatedBy: session.user.id,
          } as any,
        });

        // Create escalations if any
        if (ruleData.escalations && ruleData.escalations.length > 0) {
          await (prisma as any).notificationEscalation.createMany({
            data: normalizeEscalations(
              ruleData.escalations,
              validation.triggerType,
            ).map((escalation) => ({
              ruleId: rule.id,
              ...escalation,
            })),
          });
        }

        results.imported++;
      } catch (error: any) {
        results.skipped++;
        results.errors.push(
          `Failed to import rule "${ruleData.triggerType}": ${error.message}`,
        );
      }
    }

    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_RULE_JSON_IMPORT",
      "notification-rule",
      null,
      {
        imported: results.imported,
        skipped: results.skipped,
      },
    );

    return noStoreMutationJson({
      message: `Import completed. ${results.imported} rules imported, ${results.skipped} skipped.`,
      results,
    });
  } catch {
    return noStoreMutationJson({ message: "Import failed" }, { status: 500 });
  }
}
