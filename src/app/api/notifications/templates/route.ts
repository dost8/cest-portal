import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { validateNotificationRuleInput } from "@/lib/notification-rule-config";
import { hasRecentActiveAppSession } from "@/lib/session-auth";
import { sanitizeString } from "@/lib/sanitize";
import { logger } from "@/lib/logger";

type PredefinedNotificationTemplate = {
  name: string;
  description: string;
  triggerType: string;
  category: string;
  priority: string;
  leadDays: number[];
  customLeadDays: number[];
  emailEnabled: boolean;
  inAppEnabled: boolean;
  scheduleStart: string;
  scheduleEnd: string;
  weekdaysOnly: boolean;
  timezone: string;
  minIntervalHours: number;
  maxDailyNotifications: number;
  escalateTo: string | null;
  escalateEmail: string | null;
  escalateMobile: string | null;
  escalationLevel: number;
  maxEscalationLevels: number;
  conditions: Record<string, never>;
  emailTemplateId: string | null;
};

const TEMPLATES: PredefinedNotificationTemplate[] = [
  {
    name: "Semestral Deadline Reminder",
    description:
      "Notifies at least 1 month before the semestral report deadline, with optional follow-ups",
    triggerType: "SEMESTRAL_DEADLINE",
    category: "deadlines",
    priority: "high",
    leadDays: [30, 15, 7],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    weekdaysOnly: true,
    timezone: "Asia/Manila",
    minIntervalHours: 24,
    maxDailyNotifications: 3,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
  {
    name: "Liquidation Overdue Alert",
    description: "Alerts when liquidation is overdue with escalating priority",
    triggerType: "LIQUIDATION_OVERDUE",
    category: "overdue",
    priority: "critical",
    leadDays: [0],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "08:00",
    scheduleEnd: "20:00",
    weekdaysOnly: false,
    timezone: "Asia/Manila",
    minIntervalHours: 12,
    maxDailyNotifications: 5,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
  {
    name: "Fund Release Confirmation",
    description: "Confirms when funds are released to projects",
    triggerType: "FUND_RELEASE",
    category: "confirmations",
    priority: "medium",
    leadDays: [0],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    weekdaysOnly: true,
    timezone: "Asia/Manila",
    minIntervalHours: 1,
    maxDailyNotifications: 1,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
  {
    name: "Project Timeline Expiry",
    description:
      "Sends one configurable reminder 4 months before the project end date",
    triggerType: "TIMELINE_EXPIRY",
    category: "deadlines",
    priority: "high",
    leadDays: [120],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    weekdaysOnly: true,
    timezone: "Asia/Manila",
    minIntervalHours: 48,
    maxDailyNotifications: 2,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
  {
    name: "Extension Submission Target",
    description:
      "Reminds project leaders to submit extension requests at least 3 months before project end",
    triggerType: "EXTENSION_SUBMISSION_DUE",
    category: "deadlines",
    priority: "high",
    leadDays: [90],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    weekdaysOnly: true,
    timezone: "Asia/Manila",
    minIntervalHours: 24,
    maxDailyNotifications: 3,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
  {
    name: "Continued Funding Submission Target",
    description:
      "Reminds project leaders to submit continued funding requirements at least 2 months before project end",
    triggerType: "CONTINUED_FUNDING_SUBMISSION_DUE",
    category: "deadlines",
    priority: "high",
    leadDays: [60],
    customLeadDays: [],
    emailEnabled: true,
    inAppEnabled: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    weekdaysOnly: true,
    timezone: "Asia/Manila",
    minIntervalHours: 24,
    maxDailyNotifications: 3,
    escalateTo: null,
    escalateEmail: null,
    escalateMobile: null,
    escalationLevel: 1,
    maxEscalationLevels: 3,
    conditions: {},
    emailTemplateId: null,
  },
];

function sanitizeOptionalTemplateText(value: unknown, maxLength: number) {
  return typeof value === "string" ? sanitizeString(value, maxLength) : "";
}

async function requireFreshSettingsSession(req: NextRequest, session: any) {
  if (!session || !(await hasRecentActiveAppSession(req, session))) {
    return NextResponse.json(
      {
        message: "Please sign in again before changing notification templates.",
      },
      { status: 401 },
    );
  }

  return null;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  if (type === "predefined") {
    return NextResponse.json({ templates: TEMPLATES });
  }

  const templates = await prisma.notificationRule.findMany({
    where: { isTemplate: true },
    orderBy: { templateUses: "desc" },
  });

  return NextResponse.json({
    templates: templates.map((template) => ({
      ...template,
      leadDays: JSON.parse(template.leadDays || "[]"),
      customLeadDays: JSON.parse(template.customLeadDays || "[]"),
      conditions: JSON.parse(template.conditions || "{}"),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireFreshSettingsSession(req, session);
  if (freshSessionError) return freshSessionError;

  const body = await req.json().catch(() => null);
  const templateId =
    typeof body?.templateId === "string"
      ? body.templateId.trim().slice(0, 128)
      : "";
  const triggerType =
    typeof body?.triggerType === "string"
      ? body.triggerType.trim().slice(0, 80)
      : "";
  const name = sanitizeOptionalTemplateText(body?.name, 160);
  const description = sanitizeOptionalTemplateText(body?.description, 500);

  if (!templateId) {
    return NextResponse.json(
      { message: "Template ID is required" },
      { status: 400 },
    );
  }

  try {
    let template;

    if (templateId.startsWith("predefined_")) {
      const predefinedIndex = parseInt(templateId.replace("predefined_", ""));
      template = TEMPLATES[predefinedIndex];
      if (!template) {
        return NextResponse.json(
          { message: "Template not found" },
          { status: 404 },
        );
      }
    } else {
      template = await prisma.notificationRule.findUnique({
        where: { id: templateId, isTemplate: true },
        include: {
          escalations: true,
        },
      });
      if (!template) {
        return NextResponse.json(
          { message: "Template not found" },
          { status: 404 },
        );
      }
    }

    const validation = validateNotificationRuleInput({
      triggerType: triggerType || template.triggerType,
      timezone: template.timezone,
    });
    if (!validation.ok) {
      return NextResponse.json(
        { message: validation.message },
        { status: 400 },
      );
    }

    const newRule = await prisma.notificationRule.create({
      data: {
        triggerType: validation.triggerType,
        name: name || `${template.name} - Copy`,
        description: description || template.description,
        category: template.category,
        priority: template.priority,
        leadDays:
          typeof template.leadDays === "string"
            ? template.leadDays
            : JSON.stringify(template.leadDays),
        customLeadDays:
          typeof template.customLeadDays === "string"
            ? template.customLeadDays
            : JSON.stringify(template.customLeadDays || []),
        emailEnabled: template.emailEnabled,
        inAppEnabled: template.inAppEnabled,
        scheduleStart: template.scheduleStart,
        scheduleEnd: template.scheduleEnd,
        weekdaysOnly: template.weekdaysOnly,
        timezone: validation.timezone,
        minIntervalHours: template.minIntervalHours,
        maxDailyNotifications: template.maxDailyNotifications,
        escalateTo: template.escalateTo ?? null,
        escalateEmail: template.escalateEmail ?? null,
        escalateMobile: template.escalateMobile ?? null,
        escalationLevel: template.escalationLevel ?? 1,
        maxEscalationLevels: template.maxEscalationLevels ?? 3,
        conditions:
          typeof template.conditions === "string"
            ? template.conditions
            : JSON.stringify(template.conditions || {}),
        emailTemplateId: template.emailTemplateId ?? null,
        createdBy: session.user.id,
        updatedBy: session.user.id,
        escalations:
          Array.isArray((template as any).escalations) &&
          (template as any).escalations.length > 0
            ? {
                create: (template as any).escalations.map(
                  (escalation: any, index: number) => ({
                    level: escalation.level ?? index + 1,
                    triggerType: validation.triggerType,
                    delayHours: escalation.delayHours ?? 24,
                    escalateTo: escalation.escalateTo || null,
                    escalateEmail: escalation.escalateEmail || null,
                    escalateMobile: escalation.escalateMobile || null,
                    emailEnabled: escalation.emailEnabled ?? true,
                    conditions:
                      typeof escalation.conditions === "string"
                        ? escalation.conditions
                        : JSON.stringify(escalation.conditions || {}),
                  }),
                ),
              }
            : undefined,
      },
      include: {
        escalations: true,
      },
    });

    // Only increment template uses for database-stored templates, not predefined ones
    if (!templateId.startsWith("predefined_") && (template as any).id) {
      await prisma.notificationRule.update({
        where: { id: (template as any).id },
        data: { templateUses: { increment: 1 } },
      });
    }

    return NextResponse.json({
      ...newRule,
      leadDays: JSON.parse(newRule.leadDays || "[]"),
      customLeadDays: JSON.parse(newRule.customLeadDays || "[]"),
      conditions: JSON.parse(newRule.conditions || "{}"),
    });
  } catch (error) {
    logger.error("Failed to create notification rule from template:", error);
    return NextResponse.json(
      { message: "Failed to create rule from template" },
      { status: 500 },
    );
  }
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireFreshSettingsSession(req, session);
  if (freshSessionError) return freshSessionError;

  const body = await req.json().catch(() => null);
  const ruleId =
    typeof body?.ruleId === "string" ? body.ruleId.trim().slice(0, 128) : "";
  const name = sanitizeOptionalTemplateText(body?.name, 160);
  const description = sanitizeOptionalTemplateText(body?.description, 500);

  if (!ruleId || !name) {
    return NextResponse.json(
      { message: "Rule ID and name are required" },
      { status: 400 },
    );
  }

  try {
    const rule = await prisma.notificationRule.findUnique({
      where: { id: ruleId },
      include: {
        escalations: true,
      },
    });
    if (!rule) {
      return NextResponse.json({ message: "Rule not found" }, { status: 404 });
    }

    const template = await prisma.notificationRule.create({
      data: {
        triggerType: `TEMPLATE_${rule.triggerType}`,
        name,
        description: description || `Template based on ${rule.name}`,
        category: rule.category,
        priority: rule.priority,
        leadDays: rule.leadDays,
        customLeadDays: rule.customLeadDays,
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
        conditions: rule.conditions,
        emailTemplateId: rule.emailTemplateId,
        isTemplate: true,
        createdBy: session.user.id,
        updatedBy: session.user.id,
        escalations:
          rule.escalations.length > 0
            ? {
                create: rule.escalations.map((escalation) => ({
                  level: escalation.level,
                  triggerType: `TEMPLATE_${rule.triggerType}`,
                  delayHours: escalation.delayHours,
                  escalateTo: escalation.escalateTo,
                  escalateEmail: escalation.escalateEmail,
                  escalateMobile: escalation.escalateMobile,
                  emailEnabled: escalation.emailEnabled,
                  conditions: escalation.conditions,
                })),
              }
            : undefined,
      },
      include: {
        escalations: true,
      },
    });

    return NextResponse.json({
      ...template,
      leadDays: JSON.parse(template.leadDays || "[]"),
      customLeadDays: JSON.parse(template.customLeadDays || "[]"),
      conditions: JSON.parse(template.conditions || "{}"),
    });
  } catch (error) {
    logger.error("Failed to create notification template:", error);
    return NextResponse.json(
      { message: "Failed to create template" },
      { status: 500 },
    );
  }
}
