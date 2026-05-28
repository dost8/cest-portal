import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { sanitizeSheetName, styleHeaderRow } from "@/lib/excel";
import { notificationTriggerLabels } from "@/lib/notification-rule-config";
import { exportHeaders } from "@/lib/export-security";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function buildWhere(searchParams: URLSearchParams) {
  const where: Record<string, unknown> = {};
  const search = searchParams.get("search")?.trim();
  const category = searchParams.get("category");
  const enabled = searchParams.get("enabled");

  if (category && category !== "all") {
    where.category = category;
  }
  if (enabled && enabled !== "all") {
    where.enabled = enabled === "true";
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { triggerType: { contains: search, mode: "insensitive" } },
      { escalateTo: { contains: search, mode: "insensitive" } },
    ];
  }

  return where;
}

function buildOrderBy(searchParams: URLSearchParams) {
  const sort = searchParams.get("sort") || "name";
  const order = searchParams.get("order") === "desc" ? "desc" : "asc";
  const allowedSorts = new Set([
    "triggerType",
    "category",
    "priority",
    "enabled",
    "createdAt",
    "name",
  ]);

  return { [allowedSorts.has(sort) ? sort : "name"]: order };
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before exporting reminder rules.",
  );
  if (freshSessionError) return freshSessionError;

  const { searchParams } = new URL(req.url);
  const rules = (await (prisma as any).notificationRule.findMany({
    where: buildWhere(searchParams),
    orderBy: buildOrderBy(searchParams),
    include: {
      escalations: { orderBy: { level: "asc" } },
    },
  })) as any[];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();

  const rulesSheet = workbook.addWorksheet(sanitizeSheetName("Reminder Rules"));
  rulesSheet.columns = [
    { header: "Name", key: "name", width: 32 },
    { header: "Trigger Type", key: "triggerType", width: 30 },
    { header: "Trigger Label", key: "triggerLabel", width: 34 },
    { header: "Description", key: "description", width: 42 },
    { header: "Enabled", key: "enabled", width: 12 },
    { header: "Category", key: "category", width: 16 },
    { header: "Priority", key: "priority", width: 14 },
    { header: "Lead Days", key: "leadDays", width: 18 },
    { header: "Extra Days", key: "customLeadDays", width: 18 },
    { header: "Email", key: "emailEnabled", width: 12 },
    { header: "Inside Portal", key: "inAppEnabled", width: 14 },
    { header: "Earliest Send", key: "scheduleStart", width: 14 },
    { header: "Latest Send", key: "scheduleEnd", width: 14 },
    { header: "Weekdays Only", key: "weekdaysOnly", width: 15 },
    { header: "Timezone", key: "timezone", width: 18 },
    { header: "Min Gap Hours", key: "minIntervalHours", width: 15 },
    { header: "Max Daily", key: "maxDailyNotifications", width: 12 },
    { header: "Follow-Up Count", key: "followUpCount", width: 16 },
    { header: "Follow Up With", key: "escalateTo", width: 22 },
    { header: "Follow-Up Email", key: "escalateEmail", width: 28 },
    { header: "Follow-Up Mobile", key: "escalateMobile", width: 18 },
    { header: "Template", key: "isTemplate", width: 12 },
    { header: "Template Uses", key: "templateUses", width: 14 },
    { header: "Conditions", key: "conditions", width: 36 },
    { header: "Created At", key: "createdAt", width: 24 },
    { header: "Updated At", key: "updatedAt", width: 24 },
  ];
  styleHeaderRow(rulesSheet.getRow(1));
  rulesSheet.views = [{ state: "frozen", ySplit: 1 }];

  rulesSheet.addRows(
    rules.map((rule) => ({
      name: rule.name || "",
      triggerType: rule.triggerType,
      triggerLabel:
        notificationTriggerLabels[rule.triggerType] || rule.triggerType,
      description: rule.description || "",
      enabled: rule.enabled ? "Yes" : "No",
      category: rule.category || "",
      priority: rule.priority || "",
      leadDays: parseJson<number[]>(rule.leadDays, []).join(";"),
      customLeadDays: parseJson<number[]>(rule.customLeadDays, []).join(";"),
      emailEnabled: rule.emailEnabled ? "Yes" : "No",
      inAppEnabled: rule.inAppEnabled ? "Yes" : "No",
      scheduleStart: rule.scheduleStart || "",
      scheduleEnd: rule.scheduleEnd || "",
      weekdaysOnly: rule.weekdaysOnly ? "Yes" : "No",
      timezone: rule.timezone || "",
      minIntervalHours: rule.minIntervalHours ?? "",
      maxDailyNotifications: rule.maxDailyNotifications ?? "",
      followUpCount: rule.escalations?.length || 0,
      escalateTo: rule.escalateTo || "",
      escalateEmail: rule.escalateEmail || "",
      escalateMobile: rule.escalateMobile || "",
      isTemplate: rule.isTemplate ? "Yes" : "No",
      templateUses: rule.templateUses ?? 0,
      conditions: JSON.stringify(parseJson(rule.conditions, {})),
      createdAt: rule.createdAt?.toISOString?.() || "",
      updatedAt: rule.updatedAt?.toISOString?.() || "",
    })),
  );

  const followUpSheet = workbook.addWorksheet(
    sanitizeSheetName("Follow Up Steps"),
  );
  followUpSheet.columns = [
    { header: "Rule Name", key: "ruleName", width: 32 },
    { header: "Trigger Type", key: "triggerType", width: 30 },
    { header: "Step", key: "level", width: 10 },
    { header: "Delay Hours", key: "delayHours", width: 14 },
    { header: "Send Follow-Up To", key: "escalateTo", width: 24 },
    { header: "Follow-Up Email", key: "escalateEmail", width: 28 },
    { header: "Follow-Up Mobile", key: "escalateMobile", width: 18 },
    { header: "Email", key: "emailEnabled", width: 12 },
    { header: "Conditions", key: "conditions", width: 36 },
  ];
  styleHeaderRow(followUpSheet.getRow(1));
  followUpSheet.views = [{ state: "frozen", ySplit: 1 }];

  for (const rule of rules) {
    for (const escalation of rule.escalations || []) {
      followUpSheet.addRow({
        ruleName:
          rule.name ||
          notificationTriggerLabels[rule.triggerType] ||
          rule.triggerType,
        triggerType: rule.triggerType,
        level: escalation.level,
        delayHours: escalation.delayHours,
        escalateTo: escalation.escalateTo || "",
        escalateEmail: escalation.escalateEmail || "",
        escalateMobile: escalation.escalateMobile || "",
        emailEnabled: escalation.emailEnabled ? "Yes" : "No",
        conditions: JSON.stringify(parseJson(escalation.conditions, {})),
      });
    }
  }

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await logSensitiveMutation(
    req,
    session as any,
    "NOTIFICATION_RULE_XLSX_EXPORT",
    "notification-rule",
    null,
    {
      count: rules.length,
    },
  );

  return new NextResponse(buffer as BodyInit, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `reminder-rules-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
