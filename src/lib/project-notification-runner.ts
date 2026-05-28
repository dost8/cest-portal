import { addDays, endOfDay, isEqual, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { emailService } from "@/lib/email";
import { buildConfiguredEmailTemplate } from "@/lib/email-template-config";
import { type EmailTemplateType } from "@/lib/email-templates";
import { isValidTimeZone } from "@/lib/notification-rule-config";
import { ensureRecommendedNotificationRules } from "@/lib/recommended-notification-rules";
import { invalidateNotificationLogCache } from "@/lib/db-cache";

const TRIGGER_TO_TEMPLATE: Partial<Record<string, EmailTemplateType>> = {
  SEMESTRAL_DEADLINE: "SEMESTRAL_DUE",
  SEMESTRAL_OVERDUE: "SEMESTRAL_OVERDUE",
  SEMESTRAL_REPORTING_DEADLINE: "SEMESTRAL_REPORTING_DUE",
  SEMESTRAL_REPORTING_OVERDUE: "SEMESTRAL_REPORTING_OVERDUE",
  LIQUIDATION_DEADLINE: "LIQUIDATION_DUE",
  LIQUIDATION_OVERDUE: "LIQUIDATION_OVERDUE",
  FUND_RELEASE: "GENERAL",
  TIMELINE_EXPIRY: "TIMELINE_EXPIRY",
  TIMELINE_EXPIRED: "TIMELINE_EXPIRED",
  EXTENSION_REMINDER: "GENERAL",
  EXTENSION_SUBMISSION_DUE: "GENERAL",
  EXTENSION_PROCESSING_WINDOW: "GENERAL",
  FUNDING_RENEWAL_REMINDER: "GENERAL",
  CONTINUED_FUNDING_SUBMISSION_DUE: "GENERAL",
};

const PROJECT_END_TRIGGER_TYPES = new Set([
  "TIMELINE_EXPIRY",
  "TIMELINE_EXPIRED",
  "EXTENSION_REMINDER",
  "EXTENSION_SUBMISSION_DUE",
  "EXTENSION_PROCESSING_WINDOW",
  "FUNDING_RENEWAL_REMINDER",
  "CONTINUED_FUNDING_SUBMISSION_DUE",
]);

const PROJECT_END_MESSAGES: Record<string, string> = {
  EXTENSION_REMINDER:
    "The project is approaching its end date. Please review whether a duration extension is needed and start preparing the required documents.",
  EXTENSION_SUBMISSION_DUE:
    "The recommended target for submitting a project extension request is now due. Please submit the extension request at least 3 months before the project end date.",
  EXTENSION_PROCESSING_WINDOW:
    "The project is within the final processing window before its end date. Please coordinate any pending extension processing immediately.",
  FUNDING_RENEWAL_REMINDER:
    "The project is approaching its end date. Please review whether renewal of funding or continued support is needed.",
  CONTINUED_FUNDING_SUBMISSION_DUE:
    "The recommended target for submitting continued funding requirements is now due. Please submit continued funding documents at least 2 months before the project end date.",
};

const WEEKDAY_INDEX_BY_NAME: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function parseNotificationPreferences(raw: unknown) {
  try {
    const parsed =
      typeof raw === "string" ? JSON.parse(raw || "{}") : (raw ?? {});
    return {
      email: parsed?.email !== false,
      inApp: parsed?.inApp !== false,
    };
  } catch {
    return {
      email: true,
      inApp: true,
    };
  }
}

function getDateTimePartsInTimeZone(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || "";

  return {
    dateKey: `${getPart("year")}-${getPart("month")}-${getPart("day")}`,
    hour: Number(getPart("hour")),
    minute: Number(getPart("minute")),
    weekday: WEEKDAY_INDEX_BY_NAME[getPart("weekday")] ?? 0,
  };
}

function parseLeadDays(raw: string | null | undefined) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((value): value is number => Number.isFinite(value))
      : [];
  } catch {
    return [];
  }
}

function getProjectDeadline(project: any, triggerType: string) {
  if (
    triggerType === "SEMESTRAL_DEADLINE" ||
    triggerType === "SEMESTRAL_OVERDUE"
  ) {
    return project.semestralDeadline;
  }
  if (
    triggerType === "SEMESTRAL_REPORTING_DEADLINE" ||
    triggerType === "SEMESTRAL_REPORTING_OVERDUE"
  ) {
    return project.semestralReportingDeadline;
  }
  if (
    triggerType === "LIQUIDATION_DEADLINE" ||
    triggerType === "LIQUIDATION_OVERDUE"
  ) {
    return project.liquidationDueDate;
  }
  if (triggerType === "FUND_RELEASE") {
    return project.dateOfFundRelease;
  }
  if (PROJECT_END_TRIGGER_TYPES.has(triggerType)) {
    return project.projectEnd;
  }
  return null;
}

export async function processProjectNotifications(now = new Date()) {
  await ensureRecommendedNotificationRules();

  const rules = await prisma.notificationRule.findMany({
    where: { enabled: true },
  });
  const leadDaysFromRules = rules.flatMap((rule) => [
    ...parseLeadDays(rule.leadDays),
    ...parseLeadDays(rule.customLeadDays),
  ]);
  if (leadDaysFromRules.length === 0) {
    return {
      processedProjects: 0,
      createdNotifications: 0,
      sent: 0,
      failed: 0,
    };
  }

  const maxLeadDays = Math.max(
    ...leadDaysFromRules.map((value) => Math.abs(value)),
  );
  const deadlineWindow = {
    gte: startOfDay(addDays(now, -maxLeadDays)),
    lte: endOfDay(addDays(now, maxLeadDays)),
  };
  const notifications: Array<{
    projectId: string;
    ruleId: string;
    triggerType: string;
    channel: "EMAIL" | "IN_APP";
    recipient: string;
    status: string;
    errorMsg: string | null;
    metadata?: string;
  }> = [];

  const ongoingProjects = await prisma.project.findMany({
    where: {
      status: "ONGOING",
      OR: [
        { semestralDeadline: deadlineWindow },
        { semestralReportingDeadline: deadlineWindow },
        { dateOfFundRelease: deadlineWindow },
        { liquidationDueDate: deadlineWindow },
        { projectEnd: deadlineWindow },
      ],
    },
    select: {
      id: true,
      cestCode: true,
      title: true,
      implementingAgency: true,
      projectLeader: true,
      projectLeaderEmail: true,
      agencyEmail: true,
      province: true,
      semestralDeadline: true,
      semestralReportingDeadline: true,
      dateOfFundRelease: true,
      liquidationDueDate: true,
      projectStart: true,
      projectEnd: true,
      status: true,
      liquidationStatus: true,
      dostFunding: true,
      amountLiquidated: true,
    },
  });

  const emails = Array.from(
    new Set(
      ongoingProjects
        .flatMap((project) => [project.projectLeaderEmail, project.agencyEmail])
        .filter((value): value is string => Boolean(value))
        .map((value) => value.toLowerCase().trim()),
    ),
  );
  const recipientUsers = emails.length
    ? await prisma.user.findMany({
        where: {
          active: true,
          deleted: false,
          email: { in: emails },
        },
        select: {
          email: true,
          notifications: true,
        },
      })
    : [];
  const userByEmail = new Map<string, { notifications: string | null }>();
  for (const user of recipientUsers) {
    if (user.email)
      userByEmail.set(user.email.toLowerCase(), {
        notifications: user.notifications,
      });
  }

  for (const project of ongoingProjects) {
    for (const rule of rules) {
      const ruleTimeZone =
        rule.timezone && isValidTimeZone(rule.timezone)
          ? rule.timezone
          : "Asia/Manila";
      const currentInRuleTimeZone = getDateTimePartsInTimeZone(
        now,
        ruleTimeZone,
      );
      const todayInRuleTimeZone = startOfDay(
        new Date(`${currentInRuleTimeZone.dateKey}T00:00:00`),
      );

      if (
        rule.weekdaysOnly &&
        (currentInRuleTimeZone.weekday < 1 || currentInRuleTimeZone.weekday > 5)
      ) {
        continue;
      }

      if (rule.scheduleStart && rule.scheduleEnd) {
        const [startH, startM] = rule.scheduleStart.split(":").map(Number);
        const [endH, endM] = rule.scheduleEnd.split(":").map(Number);
        const startMinutes = startH * 60 + (startM || 0);
        const endMinutes = endH * 60 + (endM || 0);
        const currentMinutes =
          currentInRuleTimeZone.hour * 60 + currentInRuleTimeZone.minute;
        if (currentMinutes < startMinutes || currentMinutes > endMinutes)
          continue;
      }

      const deadlineField = getProjectDeadline(project, rule.triggerType);
      if (!deadlineField) continue;

      const deadline = startOfDay(deadlineField);
      const leadDaysArr = Array.from(
        new Set([
          ...parseLeadDays(rule.leadDays),
          ...parseLeadDays(rule.customLeadDays),
        ]),
      );
      if (leadDaysArr.length === 0) continue;

      const triggerDates = leadDaysArr.map((leadDay) => {
        const isPostDeadlineRule =
          rule.triggerType.includes("OVERDUE") ||
          rule.triggerType.includes("EXPIRED");
        return addDays(deadline, isPostDeadlineRule ? leadDay : -leadDay);
      });

      for (const triggerDate of triggerDates) {
        const triggerDateKey = getDateTimePartsInTimeZone(
          triggerDate,
          ruleTimeZone,
        ).dateKey;
        if (
          currentInRuleTimeZone.dateKey !== triggerDateKey &&
          !isEqual(todayInRuleTimeZone, triggerDate)
        ) {
          continue;
        }

        const recipient = (
          project.projectLeaderEmail ||
          project.agencyEmail ||
          ""
        ).trim();
        const recipientPrefsSource = recipient
          ? userByEmail.get(recipient.toLowerCase())?.notifications
          : undefined;
        const recipientPrefs =
          parseNotificationPreferences(recipientPrefsSource);

        if (rule.minIntervalHours) {
          const minIntervalMs = rule.minIntervalHours * 60 * 60 * 1000;
          const recentNotification = await prisma.notificationLog.findFirst({
            where: {
              projectId: project.id,
              triggerType: rule.triggerType,
              sentAt: { gte: new Date(now.getTime() - minIntervalMs) },
            },
          });
          if (recentNotification) continue;
        }

        if (rule.maxDailyNotifications) {
          const todayCount = await prisma.notificationLog.count({
            where: {
              projectId: project.id,
              triggerType: rule.triggerType,
              sentAt: { gte: todayInRuleTimeZone },
            },
          });
          if (todayCount >= rule.maxDailyNotifications) continue;
        }

        const allowEmail =
          rule.emailEnabled && recipientPrefs.email && !!recipient;
        const allowInApp = rule.inAppEnabled && recipientPrefs.inApp;
        if (!allowEmail && !allowInApp) continue;

        let emailAttempted = false;
        let emailSucceeded = false;
        let inAppSucceeded = false;
        const errors: string[] = [];

        if (allowInApp) {
          inAppSucceeded = true;
        }

        if (allowEmail) {
          emailAttempted = true;
          if (!(await emailService.isSMTPConfigured())) {
            errors.push("SMTP not configured");
          } else {
            try {
              const templateType = TRIGGER_TO_TEMPLATE[rule.triggerType];
              const customMessage = PROJECT_END_MESSAGES[rule.triggerType];
              const emailTemplate = templateType
                ? await buildConfiguredEmailTemplate(
                    templateType,
                    {
                      cestCode: project.cestCode,
                      title: project.title,
                      implementingAgency: project.implementingAgency,
                      projectLeader: project.projectLeader,
                      projectLeaderEmail: project.projectLeaderEmail,
                      agencyEmail: project.agencyEmail,
                      province: project.province,
                      status: project.status,
                      liquidationStatus: project.liquidationStatus,
                      semestralDeadline:
                        project.semestralDeadline?.toISOString() ?? null,
                      semestralReportingDeadline:
                        project.semestralReportingDeadline?.toISOString() ??
                        null,
                      liquidationDueDate:
                        project.liquidationDueDate?.toISOString() ?? null,
                      projectStart: project.projectStart?.toISOString() ?? null,
                      projectEnd: project.projectEnd?.toISOString() ?? null,
                      dostFunding: project.dostFunding,
                      amountLiquidated: project.amountLiquidated,
                    },
                    customMessage,
                  )
                : null;
              const msgText = `[DOST Region VIII] ${rule.triggerType.replace(/_/g, " ")} reminder for ${project.cestCode}: ${project.title}`;
              const result = await emailService.sendEmail({
                to: recipient,
                subject:
                  emailTemplate?.subject ||
                  `[DOST Region VIII] ${project.cestCode} - ${rule.triggerType.replace(/_/g, " ")}`,
                text: emailTemplate?.text || msgText,
                html: emailTemplate?.html || `<p>${msgText}</p>`,
              });
              if (result.success) {
                emailSucceeded = true;
              } else {
                errors.push(result.message);
              }
            } catch (e: any) {
              errors.push(e.message);
            }
          }
        }

        const successfulDeliveries = [emailSucceeded, inAppSucceeded].filter(
          Boolean,
        ).length;
        const metadata = {
          channels: {
            email: allowEmail,
            inApp: allowInApp,
          },
          delivery: {
            emailAttempted,
            emailSucceeded,
            inAppSucceeded,
          },
        };

        if (allowEmail) {
          notifications.push({
            projectId: project.id,
            ruleId: rule.id,
            triggerType: rule.triggerType,
            channel: "EMAIL",
            recipient,
            status: emailSucceeded ? "sent" : "failed",
            errorMsg: errors.length > 0 ? errors.join("; ") : null,
            metadata: JSON.stringify(metadata),
          });
        }

        if (allowInApp) {
          notifications.push({
            projectId: project.id,
            ruleId: rule.id,
            triggerType: rule.triggerType,
            channel: "IN_APP",
            recipient: "IN_APP",
            status:
              inAppSucceeded || successfulDeliveries > 0 ? "sent" : "failed",
            errorMsg: null,
            metadata: JSON.stringify(metadata),
          });
        }
      }
    }
  }

  if (notifications.length > 0) {
    await prisma.notificationLog.createMany({ data: notifications });
    invalidateNotificationLogCache();
  }

  return {
    processedProjects: ongoingProjects.length,
    createdNotifications: notifications.length,
    sent: notifications.filter((notification) => notification.status === "sent")
      .length,
    failed: notifications.filter(
      (notification) => notification.status === "failed",
    ).length,
  };
}
