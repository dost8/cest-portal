import { prisma } from "@/lib/prisma";
import { emailService } from "@/lib/email";
import { buildConfiguredEmailTemplate } from "@/lib/email-template-config";
import { type QuarterlyReportEmailData } from "@/lib/email-templates";
import { isWeekend, nextMonday, format, subDays } from "date-fns";
import { logger } from "@/lib/logger";
import { ensureRecommendedNotificationRules } from "@/lib/recommended-notification-rules";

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

interface QuarterlyReportNotification {
  quarter: string;
  year: number;
  notificationDate: Date;
  deadline: Date;
  type: "reminder" | "urgent";
  daysRemaining?: number;
  recipients: string[];
}

const QUARTERLY_REPORT_TRIGGER_TYPES = [
  "QUARTERLY_REPORT_DEADLINE",
  "QUARTERLY_REPORT_URGENT",
] as const;

const DEFAULT_QUARTERLY_REPORT_LEAD_DAYS = {
  QUARTERLY_REPORT_DEADLINE: [30],
  QUARTERLY_REPORT_URGENT: [7, 5, 3, 1],
};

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

function getNextWorkingDay(date: Date): Date {
  if (isWeekend(date)) {
    return nextMonday(date);
  }
  return date;
}

export function getQuarterDeadline(year: number, quarter: string): Date {
  const quarterMap: { [key: string]: number } = {
    Q1: 3, // April (Index 3)
    Q2: 6, // July (Index 6)
    Q3: 9, // October (Index 9)
    Q4: 0, // January (Index 0) of next year
  };

  const nextQuarterStartMonth = quarterMap[quarter];
  if (nextQuarterStartMonth === undefined) {
    throw new Error(`Invalid quarter: ${quarter}`);
  }

  let nextYear = year;
  if (quarter === "Q4") {
    nextYear = year + 1;
  }

  // "5th day of the ensuing quarter"
  // "if the 5th day is falling on weekend it will move in the next working days"
  const fifthDay = new Date(nextYear, nextQuarterStartMonth, 5);

  return getNextWorkingDay(fifthDay);
}

export async function getQuarterlyReportNotificationSchedule(
  year: number,
): Promise<QuarterlyReportNotification[]> {
  await ensureRecommendedNotificationRules();

  const quarters = ["Q1", "Q2", "Q3", "Q4"];
  const schedule: QuarterlyReportNotification[] = [];

  const users = await prisma.user.findMany({
    where: {
      active: true,
      deleted: false,
      role: {
        in: ["ADMIN", "SUPER_ADMIN", "DATA_MANAGER"],
      },
    },
    select: {
      email: true,
      notifications: true,
    },
  });

  const recipients = users
    .filter((user) => parseNotificationPreferences(user.notifications).email)
    .map((u) => u.email);

  const rules = await prisma.notificationRule.findMany({
    where: {
      triggerType: { in: [...QUARTERLY_REPORT_TRIGGER_TYPES] },
    },
    select: {
      triggerType: true,
      enabled: true,
      leadDays: true,
      customLeadDays: true,
    },
  });
  const leadDayRules =
    rules.length > 0
      ? rules
          .filter((rule) => rule.enabled)
          .map((rule) => ({
            triggerType: rule.triggerType,
            leadDays: Array.from(
              new Set([
                ...parseLeadDays(rule.leadDays),
                ...parseLeadDays(rule.customLeadDays),
              ]),
            ),
          }))
          .filter((rule) => rule.leadDays.length > 0)
      : QUARTERLY_REPORT_TRIGGER_TYPES.map((triggerType) => ({
          triggerType,
          leadDays: DEFAULT_QUARTERLY_REPORT_LEAD_DAYS[triggerType],
        }));

  for (const quarter of quarters) {
    const deadline = getQuarterDeadline(year, quarter);

    for (const rule of leadDayRules) {
      for (const daysBefore of rule.leadDays) {
        const notificationDate = subDays(deadline, daysBefore);
        const adjustedNotificationDate = getNextWorkingDay(notificationDate);

        schedule.push({
          quarter,
          year,
          notificationDate: adjustedNotificationDate,
          deadline,
          type:
            rule.triggerType === "QUARTERLY_REPORT_DEADLINE"
              ? "reminder"
              : "urgent",
          daysRemaining: daysBefore,
          recipients,
        });
      }
    }
  }

  return schedule;
}

export async function sendQuarterlyReportNotification(
  quarter: string,
  year: number,
  notificationType: "reminder" | "urgent",
  daysRemaining: number,
  deadline: Date,
): Promise<{ success: boolean; message: string }> {
  try {
    const users = await prisma.user.findMany({
      where: {
        active: true,
        deleted: false,
        role: {
          in: ["ADMIN", "SUPER_ADMIN", "DATA_MANAGER"],
        },
      },
      select: {
        email: true,
        name: true,
        notifications: true,
      },
    });

    const recipients = users
      .filter((user) => parseNotificationPreferences(user.notifications).email)
      .map((u) => u.email);
    if (recipients.length === 0) {
      return {
        success: false,
        message: "No recipients found",
      };
    }

    const deadlineFormatted = format(deadline, "MMMM dd, yyyy");

    const templateType =
      notificationType === "reminder"
        ? "QUARTERLY_REPORT_REMINDER"
        : "QUARTERLY_REPORT_URGENT";

    const emailData: QuarterlyReportEmailData = {
      quarter,
      year,
      deadline: deadlineFormatted,
      daysRemaining: daysRemaining,
    };

    const { subject, html } = await buildConfiguredEmailTemplate(
      templateType,
      emailData,
    );

    const result = await emailService.sendEmail({
      to: recipients,
      subject,
      html,
    });

    if (result.success) {
      try {
        await prisma.$executeRaw`
          INSERT INTO "NotificationLog" (id, "projectId", "triggerType", channel, recipient, status, "sentAt")
          SELECT gen_random_uuid(), p.id, ${`quarterly_report_${notificationType}_${daysRemaining}d`}, 'email', ${recipients.join(", ")}, 'sent', NOW()
          FROM "Project" p
          WHERE p.status = 'ONGOING'
          LIMIT 1
        `;
      } catch {
        logger.warn(
          "Could not log quarterly report notification (no project for FK)",
        );
      }
    }

    return result;
  } catch (error: any) {
    logger.error("Error sending quarterly report notification:", error);
    return {
      success: false,
      message: error.message || "Failed to send notification",
    };
  }
}

export async function checkAndSendQuarterlyReportNotifications(): Promise<{
  success: boolean;
  message: string;
  sent: number;
}> {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const currentYear = today.getFullYear();
    // Check previous year for Q4 reports in early year
    const lastYear = currentYear - 1;

    const scheduleCurrent =
      await getQuarterlyReportNotificationSchedule(currentYear);
    const scheduleLast = await getQuarterlyReportNotificationSchedule(lastYear);
    const schedule = [...scheduleLast, ...scheduleCurrent];

    let sentCount = 0;

    for (const notification of schedule) {
      const notificationDate = new Date(notification.notificationDate);
      notificationDate.setHours(0, 0, 0, 0);

      if (notificationDate.getTime() === today.getTime()) {
        const result = await sendQuarterlyReportNotification(
          notification.quarter,
          notification.year,
          notification.type,
          notification.daysRemaining || 7,
          notification.deadline,
        );

        if (result.success) {
          sentCount++;
        }
      }
    }

    return {
      success: true,
      message: `Checked quarterly report notifications. Sent: ${sentCount}`,
      sent: sentCount,
    };
  } catch (error: any) {
    logger.error("Error checking quarterly report notifications:", error);
    return {
      success: false,
      message: error.message || "Failed to check notifications",
      sent: 0,
    };
  }
}
