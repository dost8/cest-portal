import { prisma } from "@/lib/prisma";
import { invalidateNotificationRuleCache } from "@/lib/db-cache";

export type RecommendedNotificationRule = {
  triggerType: string;
  name: string;
  description: string;
  category: string;
  priority: string;
  leadDays: number[];
  customLeadDays?: number[];
  emailEnabled?: boolean;
  inAppEnabled?: boolean;
  scheduleStart?: string;
  scheduleEnd?: string;
  weekdaysOnly?: boolean;
  timezone?: string;
  minIntervalHours?: number;
  maxDailyNotifications?: number;
  escalateTo?: string | null;
  escalateEmail?: string | null;
  escalateMobile?: string | null;
};

const DEFAULT_RULE_VALUES = {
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
};

export const recommendedNotificationRules: RecommendedNotificationRule[] = [
  {
    triggerType: "EXTENSION_REMINDER",
    name: "Extension reminder",
    description: "Recommended reminder 4 months before the project end date.",
    category: "deadlines",
    priority: "high",
    leadDays: [120],
  },
  {
    triggerType: "EXTENSION_SUBMISSION_DUE",
    name: "Extension submission target",
    description:
      "Recommended submission target at least 3 months before the project end date.",
    category: "deadlines",
    priority: "high",
    leadDays: [90],
  },
  {
    triggerType: "EXTENSION_PROCESSING_WINDOW",
    name: "Extension processing window",
    description:
      "Recommended processing window reminder within the final month before project end.",
    category: "deadlines",
    priority: "critical",
    leadDays: [30],
    minIntervalHours: 48,
  },
  {
    triggerType: "FUNDING_RENEWAL_REMINDER",
    name: "Renewal of funding reminder",
    description: "Recommended reminder 3 months before the project end date.",
    category: "deadlines",
    priority: "high",
    leadDays: [90],
  },
  {
    triggerType: "CONTINUED_FUNDING_SUBMISSION_DUE",
    name: "Continued funding submission target",
    description:
      "Recommended submission target at least 2 months before the project end date.",
    category: "deadlines",
    priority: "high",
    leadDays: [60],
  },
  {
    triggerType: "SEMESTRAL_DEADLINE",
    name: "Regular report reminder",
    description:
      "Recommended reminder at least 1 month before the regular report deadline.",
    category: "deadlines",
    priority: "high",
    leadDays: [30, 15, 7],
  },
  {
    triggerType: "SEMESTRAL_REPORTING_DEADLINE",
    name: "Second regular report reminder",
    description:
      "Recommended reminder at least 1 month before the second regular report deadline.",
    category: "deadlines",
    priority: "high",
    leadDays: [30, 15, 7],
  },
  {
    triggerType: "QUARTERLY_REPORT_DEADLINE",
    name: "Quarterly report reminder",
    description:
      "Recommended reminder at least 1 month before each quarterly report deadline.",
    category: "deadlines",
    priority: "high",
    leadDays: [30],
  },
  {
    triggerType: "QUARTERLY_REPORT_URGENT",
    name: "Quarterly report urgent follow-up",
    description:
      "Optional follow-up reminders closer to each quarterly report deadline.",
    category: "deadlines",
    priority: "critical",
    leadDays: [7, 5, 3, 1],
  },
  {
    triggerType: "LIQUIDATION_DEADLINE",
    name: "Liquidation report reminder",
    description:
      "Recommended reminder at least 1 month before liquidation report deadline.",
    category: "deadlines",
    priority: "high",
    leadDays: [30, 15, 7],
  },
  {
    triggerType: "TIMELINE_EXPIRY",
    name: "Project timeline reminder",
    description:
      "Configurable project-end reminder. Defaults to 4 months before end.",
    category: "deadlines",
    priority: "high",
    leadDays: [120],
  },
];

export async function ensureRecommendedNotificationRules() {
  let created = 0;

  for (const rule of recommendedNotificationRules) {
    const before = await prisma.notificationRule.findUnique({
      where: { triggerType: rule.triggerType },
      select: { id: true },
    });

    await prisma.notificationRule.upsert({
      where: { triggerType: rule.triggerType },
      update: {},
      create: {
        ...DEFAULT_RULE_VALUES,
        ...rule,
        leadDays: JSON.stringify(rule.leadDays),
        customLeadDays: JSON.stringify(rule.customLeadDays || []),
        conditions: "{}",
      },
    });

    if (!before) created++;
  }

  if (created > 0) {
    invalidateNotificationRuleCache();
  }

  return { created };
}
