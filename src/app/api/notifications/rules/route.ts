import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  getNotificationRulePageData,
  getNotificationRuleStats,
  serializeNotificationRule,
} from "@/lib/notification-rule-data";
import { invalidateNotificationRuleCache } from "@/lib/db-cache";
import {
  validNotificationCategories,
  validNotificationPriorities,
  validateNotificationRuleInput,
} from "@/lib/notification-rule-config";
import { ensureRecommendedNotificationRules } from "@/lib/recommended-notification-rules";
import { hasRecentActiveAppSession } from "@/lib/session-auth";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";
import {
  logSensitiveMutation,
  noStoreMutationJson,
} from "@/lib/mutation-security";

const MAX_NOTIFICATION_CONDITIONS_JSON_LENGTH = 5_000;
const MAX_NOTIFICATION_ESCALATIONS = 10;
const MAX_NOTIFICATION_LEAD_DAYS = 20;

async function requireFreshSettingsSession(req: NextRequest, session: any) {
  if (!session || !(await hasRecentActiveAppSession(req, session))) {
    return noStoreMutationJson(
      { message: "Please sign in again before changing notification rules." },
      { status: 401 },
    );
  }

  return null;
}

function parseInteger(value: unknown, field: string, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${field} must be an integer from ${min} to ${max}`);
  }
  return parsed;
}

function normalizeLeadDays(value: unknown) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error("Lead days must be an array");
  if (value.length > MAX_NOTIFICATION_LEAD_DAYS) {
    throw new Error(
      `Lead days can contain at most ${MAX_NOTIFICATION_LEAD_DAYS} values`,
    );
  }

  return Array.from(
    new Set(value.map((item) => parseInteger(item, "Lead day", 0, 3660))),
  ).sort((a, b) => b - a);
}

function normalizeConditions(value: unknown) {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Conditions must be an object");
  }

  const serialized = JSON.stringify(value);
  if (serialized.length > MAX_NOTIFICATION_CONDITIONS_JSON_LENGTH) {
    throw new Error("Conditions payload is too large");
  }

  return value;
}

function normalizeNullableText(value: unknown, maxLength: number) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new Error("Text fields must be strings");
  return sanitizeString(value, maxLength);
}

function normalizeNotificationEscalations(value: unknown) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error("Escalations must be an array");
  if (value.length > MAX_NOTIFICATION_ESCALATIONS) {
    throw new Error(
      `Escalations can contain at most ${MAX_NOTIFICATION_ESCALATIONS} levels`,
    );
  }

  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Escalation entries must be objects");
    }

    const escalation = raw as Record<string, unknown>;
    const escalateEmail = normalizeNullableText(escalation.escalateEmail, 254);
    if (escalateEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(escalateEmail)) {
      throw new Error("Escalation email is invalid");
    }

    return {
      level:
        escalation.level === undefined
          ? index + 1
          : parseInteger(escalation.level, "Escalation level", 1, 10),
      delayHours:
        escalation.delayHours === undefined
          ? 24
          : parseInteger(escalation.delayHours, "Delay hours", 1, 8760),
      escalateTo: normalizeNullableText(escalation.escalateTo, 120) || null,
      escalateEmail: escalateEmail || null,
      escalateMobile:
        normalizeNullableText(escalation.escalateMobile, 32) || null,
      emailEnabled:
        typeof escalation.emailEnabled === "boolean"
          ? escalation.emailEnabled
          : true,
      conditions: normalizeConditions(escalation.conditions) || {},
    };
  });
}

function normalizeRulePayload(
  raw: unknown,
  options: { requireTriggerType?: boolean } = {},
) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid notification rule payload");
  }

  const data = raw as Record<string, unknown>;
  const normalized: Record<string, unknown> = {};

  if (options.requireTriggerType || data.triggerType !== undefined) {
    if (typeof data.triggerType !== "string")
      throw new Error("Trigger type is required");
    normalized.triggerType = data.triggerType.trim().slice(0, 80);
  }

  for (const [field, maxLength] of [
    ["name", 160],
    ["description", 1_000],
    ["timezone", 100],
    ["scheduleStart", 5],
    ["scheduleEnd", 5],
    ["escalateTo", 120],
    ["escalateEmail", 254],
    ["escalateMobile", 32],
    ["emailTemplateId", 128],
  ] as const) {
    if (data[field] !== undefined)
      normalized[field] = normalizeNullableText(data[field], maxLength);
  }

  const email = normalized.escalateEmail;
  if (
    typeof email === "string" &&
    email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("Escalation email is invalid");
  }

  if (data.category !== undefined) {
    const category = normalizeNullableText(data.category, 40) || "general";
    if (!validNotificationCategories.has(category))
      throw new Error("Invalid notification category");
    normalized.category = category;
  }

  if (data.priority !== undefined) {
    const priority = normalizeNullableText(data.priority, 20) || "medium";
    if (!validNotificationPriorities.has(priority))
      throw new Error("Invalid notification priority");
    normalized.priority = priority;
  }

  for (const field of [
    "emailEnabled",
    "inAppEnabled",
    "weekdaysOnly",
    "enabled",
    "isTemplate",
  ] as const) {
    if (data[field] !== undefined) {
      if (typeof data[field] !== "boolean")
        throw new Error(`${field} must be a boolean`);
      normalized[field] = data[field];
    }
  }

  for (const [field, min, max] of [
    ["minIntervalHours", 0, 8760],
    ["maxDailyNotifications", 1, 100],
    ["escalationLevel", 1, 10],
    ["maxEscalationLevels", 1, 10],
  ] as const) {
    if (data[field] !== undefined && data[field] !== null) {
      normalized[field] = parseInteger(data[field], field, min, max);
    }
  }

  if (data.leadDays !== undefined)
    normalized.leadDays = normalizeLeadDays(data.leadDays);
  if (data.customLeadDays !== undefined)
    normalized.customLeadDays = normalizeLeadDays(data.customLeadDays);
  if (data.conditions !== undefined)
    normalized.conditions = normalizeConditions(data.conditions);
  if (data.escalations !== undefined)
    normalized.escalations = normalizeNotificationEscalations(data.escalations);

  return normalized;
}

function buildRuleData(data: any, userId: string) {
  const { escalations, ...ruleData } = data;
  const validated = validateNotificationRuleInput(ruleData);
  if (!validated.ok) {
    throw new Error(validated.message);
  }

  return {
    ...ruleData,
    triggerType: validated.triggerType,
    timezone: validated.timezone,
    leadDays: JSON.stringify(ruleData.leadDays || []),
    customLeadDays: JSON.stringify(ruleData.customLeadDays || []),
    conditions: JSON.stringify(ruleData.conditions || {}),
    createdBy: userId,
    updatedBy: userId,
    escalations:
      Array.isArray(escalations) && escalations.length > 0
        ? {
            create: escalations.map((escalation: any, index: number) => ({
              level: escalation.level ?? index + 1,
              triggerType: ruleData.triggerType,
              delayHours: escalation.delayHours ?? 24,
              escalateTo: escalation.escalateTo || null,
              escalateEmail: escalation.escalateEmail || null,
              escalateMobile: escalation.escalateMobile || null,
              emailEnabled: escalation.emailEnabled ?? true,
              conditions: JSON.stringify(escalation.conditions || {}),
            })),
          }
        : undefined,
  };
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  await ensureRecommendedNotificationRules();

  const { searchParams } = new URL(req.url);
  const [pageData, stats] = await Promise.all([
    getNotificationRulePageData({
      page: Math.max(1, parseInt(searchParams.get("page") || "1")),
      pageSize: Math.min(
        100,
        Math.max(10, parseInt(searchParams.get("pageSize") || "10")),
      ),
      category: searchParams.get("category"),
      enabled: searchParams.get("enabled"),
      search: searchParams.get("search"),
      sortField: searchParams.get("sort") || "name",
      sortOrder: searchParams.get("order") === "desc" ? "desc" : "asc",
    }),
    getNotificationRuleStats(),
  ]);

  return NextResponse.json({
    ...pageData,
    stats,
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireFreshSettingsSession(req, session);
  if (freshSessionError) return freshSessionError;

  try {
    const data = normalizeRulePayload(await req.json().catch(() => null), {
      requireTriggerType: true,
    });
    const rule = await prisma.notificationRule.create({
      data: buildRuleData(data, session.user.id),
      include: {
        escalations: true,
      },
    });

    invalidateNotificationRuleCache();
    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_RULE_CREATE",
      "notification-rule",
      rule.id,
      {
        triggerType: rule.triggerType,
        category: rule.category,
        priority: rule.priority,
        enabled: rule.enabled,
      },
    );

    return noStoreMutationJson(serializeNotificationRule(rule));
  } catch (error: any) {
    if (error.code === "P2002") {
      return noStoreMutationJson(
        { message: "A rule with this trigger type already exists" },
        { status: 409 },
      );
    }
    if (
      typeof error?.message === "string" &&
      (error.message.startsWith("Unsupported trigger type") ||
        error.message.startsWith("Invalid timezone") ||
        error.message === "Trigger type is required" ||
        error.message.includes("required") ||
        error.message.includes("must be") ||
        error.message.includes("Invalid") ||
        error.message.includes("invalid") ||
        error.message.includes("can contain") ||
        error.message.includes("too large"))
    ) {
      return noStoreMutationJson({ message: error.message }, { status: 400 });
    }
    return noStoreMutationJson(
      { message: "Failed to create rule" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireFreshSettingsSession(req, session);
  if (freshSessionError) return freshSessionError;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return noStoreMutationJson(
      { message: "Invalid notification rule payload" },
      { status: 400 },
    );
  }

  const rawBody = body as Record<string, unknown>;
  const id = sanitizeId(typeof rawBody.id === "string" ? rawBody.id : "");
  const rawUpdates = { ...rawBody };
  delete rawUpdates.id;
  let updates: Record<string, unknown>;

  try {
    updates = normalizeRulePayload(rawUpdates);
  } catch (error: any) {
    return noStoreMutationJson(
      { message: error.message || "Invalid notification rule payload" },
      { status: 400 },
    );
  }

  if (!id) {
    return noStoreMutationJson(
      { message: "Rule ID is required" },
      { status: 400 },
    );
  }

  const existing = await prisma.notificationRule.findUnique({ where: { id } });
  if (!existing) {
    return noStoreMutationJson({ message: "Rule not found" }, { status: 404 });
  }

  const { escalations, ...ruleUpdates } = updates;
  const ruleValidation = validateNotificationRuleInput({
    triggerType: ruleUpdates.triggerType ?? existing.triggerType,
    timezone: ruleUpdates.timezone ?? existing.timezone,
  });
  if (!ruleValidation.ok) {
    return noStoreMutationJson(
      { message: ruleValidation.message },
      { status: 400 },
    );
  }

  const data: Record<string, unknown> = {
    ...ruleUpdates,
    triggerType: ruleValidation.triggerType,
    timezone: ruleValidation.timezone,
    updatedBy: session.user.id,
  };
  if (updates.leadDays !== undefined)
    data.leadDays = JSON.stringify(updates.leadDays);
  if (updates.customLeadDays !== undefined)
    data.customLeadDays = JSON.stringify(updates.customLeadDays);
  if (updates.conditions !== undefined)
    data.conditions = JSON.stringify(updates.conditions);

  const updated = await prisma.$transaction(async (tx) => {
    if (Array.isArray(escalations)) {
      await tx.notificationEscalation.deleteMany({ where: { ruleId: id } });
    }

    return tx.notificationRule.update({
      where: { id },
      data: {
        ...(data as any),
        escalations:
          Array.isArray(escalations) && escalations.length > 0
            ? {
                create: escalations.map((escalation: any, index: number) => ({
                  level: escalation.level ?? index + 1,
                  triggerType: ruleUpdates.triggerType || existing.triggerType,
                  delayHours: escalation.delayHours ?? 24,
                  escalateTo: escalation.escalateTo || null,
                  escalateEmail: escalation.escalateEmail || null,
                  escalateMobile: escalation.escalateMobile || null,
                  emailEnabled: escalation.emailEnabled ?? true,
                  conditions: JSON.stringify(escalation.conditions || {}),
                })),
              }
            : undefined,
      },
      include: {
        escalations: true,
      },
    });
  });

  invalidateNotificationRuleCache();
  await logSensitiveMutation(
    req,
    session as any,
    "NOTIFICATION_RULE_UPDATE",
    "notification-rule",
    updated.id,
    {
      triggerType: updated.triggerType,
      changedFields: Object.keys(updates),
    },
  );

  return noStoreMutationJson(serializeNotificationRule(updated));
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  if (!(await hasRecentActiveAppSession(req, session))) {
    return noStoreMutationJson(
      { message: "Please sign in again before deleting notification rules." },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(req.url);
  const id = sanitizeId(searchParams.get("id") || "");

  if (!id) {
    return noStoreMutationJson(
      { message: "Rule ID is required" },
      { status: 400 },
    );
  }

  const existing = await prisma.notificationRule.findUnique({ where: { id } });
  if (!existing) {
    return noStoreMutationJson({ message: "Rule not found" }, { status: 404 });
  }

  await prisma.notificationRule.delete({ where: { id } });

  invalidateNotificationRuleCache();
  await logSensitiveMutation(
    req,
    session as any,
    "NOTIFICATION_RULE_DELETE",
    "notification-rule",
    id,
    {
      triggerType: existing.triggerType,
      category: existing.category,
      priority: existing.priority,
    },
  );

  return noStoreMutationJson({ message: "Rule deleted successfully" });
}
