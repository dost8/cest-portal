import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { invalidateNotificationRuleCache } from "@/lib/db-cache";
import {
  getImportValue,
  parseImportBoolean,
  parseImportJson,
  parseImportNumber,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import {
  validNotificationCategories as validCategories,
  validNotificationPriorities as validPriorities,
  validateNotificationRuleInput,
} from "@/lib/notification-rule-config";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";
import { sanitizeEmail, sanitizeString } from "@/lib/sanitize";

const MAX_NOTIFICATION_RULE_IMPORT_ROWS = 100;
const MAX_NOTIFICATION_RULE_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_NOTIFICATION_RULE_LEAD_DAYS = 20;
const MAX_NOTIFICATION_RULE_IMPORT_ESCALATIONS = 10;
const MAX_NOTIFICATION_RULE_IMPORT_JSON_LENGTH = 5_000;

function parseNumberList(value: string) {
  return value
    .split(/[;,|]/)
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item) && item >= 0 && item <= 3660)
    .slice(0, MAX_NOTIFICATION_RULE_LEAD_DAYS);
}

function parseBoundedJson<T>(value: string, fallback: T): T {
  if (value.length > MAX_NOTIFICATION_RULE_IMPORT_JSON_LENGTH) {
    throw new Error("JSON payload is too large");
  }

  return parseImportJson(value, fallback);
}

function parseBoundedInteger(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) {
  const parsed = Number(value ?? fallback);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
}

function normalizeImportedEscalations(raw: unknown, triggerType: string) {
  if (!Array.isArray(raw)) return [];
  if (raw.length > MAX_NOTIFICATION_RULE_IMPORT_ESCALATIONS) {
    throw new Error(
      `Escalations can contain at most ${MAX_NOTIFICATION_RULE_IMPORT_ESCALATIONS} levels`,
    );
  }

  return raw.map((entry, escalationIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("Escalation entries must be objects");
    }

    const escalation = entry as Record<string, unknown>;
    const escalateEmail = sanitizeEmail(String(escalation.escalateEmail || ""));

    return {
      level: parseBoundedInteger(escalation.level, escalationIndex + 1, 1, 10),
      triggerType,
      delayHours: parseBoundedInteger(escalation.delayHours, 24, 1, 8760),
      escalateTo:
        sanitizeString(String(escalation.escalateTo || ""), 120) || null,
      escalateEmail: escalateEmail || null,
      escalateMobile:
        sanitizeString(String(escalation.escalateMobile || ""), 32) || null,
      emailEnabled:
        typeof escalation.emailEnabled === "boolean"
          ? escalation.emailEnabled
          : true,
      conditions: JSON.stringify(
        parseBoundedJson(JSON.stringify(escalation.conditions || {}), {}),
      ),
    };
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreImportJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing notification rules.",
  );
  if (freshSessionError) return freshSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "notification rule import file",
      maxBytes: MAX_NOTIFICATION_RULE_IMPORT_BYTES,
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceSpreadsheetImportRowLimit(
    rows,
    MAX_NOTIFICATION_RULE_IMPORT_ROWS,
  );
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      const validation = validateNotificationRuleInput({
        triggerType: getImportValue(row, ["triggerType", "trigger type"]),
        timezone: parseImportString(row, ["timezone"]) || "Asia/Manila",
      });
      if (!validation.ok) throw new Error(validation.message);
      const triggerType = validation.triggerType;

      const existing = await prisma.notificationRule.findUnique({
        where: { triggerType },
      });
      if (existing)
        throw new Error(
          `Rule with trigger type "${triggerType}" already exists`,
        );

      const priority = (
        parseImportString(row, ["priority"]) || "medium"
      ).toLowerCase();
      const category = (
        parseImportString(row, ["category"]) || "general"
      ).toLowerCase();
      if (!validPriorities.has(priority))
        throw new Error(`Invalid priority "${priority}"`);
      if (!validCategories.has(category))
        throw new Error(`Invalid category "${category}"`);

      const leadDaysRaw = getImportValue(row, ["leadDays", "lead days"]);
      const customLeadDaysRaw = getImportValue(row, [
        "customLeadDays",
        "custom lead days",
      ]);
      const escalationsRaw = getImportValue(row, ["escalations"]);

      const leadDays = leadDaysRaw ? parseNumberList(leadDaysRaw) : [];
      const customLeadDays = customLeadDaysRaw
        ? parseNumberList(customLeadDaysRaw)
        : [];
      const escalations = normalizeImportedEscalations(
        escalationsRaw ? parseBoundedJson(escalationsRaw, [] as never) : [],
        triggerType,
      );
      const conditions = parseBoundedJson(
        getImportValue(row, ["conditions"]),
        {},
      );

      await prisma.notificationRule.create({
        data: {
          triggerType,
          name: sanitizeString(
            parseImportString(row, ["name"]) || triggerType,
            160,
          ),
          description: sanitizeString(
            parseImportString(row, ["description"]) || "",
            1000,
          ),
          enabled: parseImportBoolean(row, ["enabled"], true),
          leadDays: JSON.stringify(leadDays),
          customLeadDays: JSON.stringify(customLeadDays),
          emailEnabled: parseImportBoolean(
            row,
            ["emailEnabled", "email enabled"],
            true,
          ),
          inAppEnabled: parseImportBoolean(
            row,
            ["inAppEnabled", "in app enabled"],
            true,
          ),
          scheduleStart:
            parseImportString(row, ["scheduleStart", "schedule start"]) ||
            "09:00",
          scheduleEnd:
            parseImportString(row, ["scheduleEnd", "schedule end"]) || "17:00",
          weekdaysOnly: parseImportBoolean(
            row,
            ["weekdaysOnly", "weekdays only"],
            true,
          ),
          timezone: validation.timezone,
          minIntervalHours:
            parseImportNumber(row, [
              "minIntervalHours",
              "min interval hours",
            ]) ?? 24,
          maxDailyNotifications:
            parseImportNumber(row, [
              "maxDailyNotifications",
              "max daily notifications",
            ]) ?? 3,
          escalateTo:
            sanitizeString(
              parseImportString(row, ["escalateTo", "escalate to"]) || "",
              120,
            ) || null,
          escalateEmail:
            sanitizeEmail(
              parseImportString(row, ["escalateEmail", "escalate email"]) || "",
            ) || null,
          escalateMobile:
            sanitizeString(
              parseImportString(row, ["escalateMobile", "escalate mobile"]) ||
                "",
              32,
            ) || null,
          escalationLevel:
            parseImportNumber(row, ["escalationLevel", "escalation level"]) ??
            1,
          maxEscalationLevels:
            parseImportNumber(row, [
              "maxEscalationLevels",
              "max escalation levels",
            ]) ?? 3,
          conditions: JSON.stringify(conditions),
          category,
          priority,
          isTemplate: parseImportBoolean(
            row,
            ["isTemplate", "is template"],
            false,
          ),
          createdBy: session.user.id,
          updatedBy: session.user.id,
          escalations:
            escalations.length > 0
              ? {
                  create: escalations,
                }
              : undefined,
        },
      });

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateNotificationRuleCache();
  await logSpreadsheetImport(req, session as any, "notification-rules", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
