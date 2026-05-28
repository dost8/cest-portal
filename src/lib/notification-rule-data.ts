import type { Prisma } from "@prisma/client";
import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const NOTIFICATION_RULE_PAGE_TTL = 60 * 1000;
const NOTIFICATION_RULE_STATS_TTL = 60 * 1000;

export interface NotificationRuleListItem {
  id: string;
  triggerType: string;
  name?: string;
  description?: string;
  enabled: boolean;
  leadDays: number[];
  customLeadDays?: number[];
  emailEnabled: boolean;
  inAppEnabled: boolean;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  weekdaysOnly: boolean;
  timezone?: string | null;
  minIntervalHours?: number | null;
  maxDailyNotifications?: number | null;
  escalateTo?: string | null;
  escalateEmail?: string | null;
  escalateMobile?: string | null;
  escalationLevel: number;
  maxEscalationLevels: number;
  conditions?: Record<string, any>;
  category?: string | null;
  priority: string;
  isTemplate: boolean;
  templateUses: number;
  createdAt: string;
  updatedAt: string;
  escalations?: any[];
  deliveryReports?: any[];
  _count?: {
    escalations: number;
    deliveryReports?: number;
  };
}

export interface NotificationRulePageData {
  rules: NotificationRuleListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NotificationRuleStats {
  totalRules: number;
  enabledRules: number;
  disabledRules: number;
  escalationRules: number;
}

export function serializeNotificationRule(rule: any): NotificationRuleListItem {
  return {
    ...rule,
    leadDays: JSON.parse(rule.leadDays || "[]"),
    customLeadDays: JSON.parse(rule.customLeadDays || "[]"),
    conditions: JSON.parse(rule.conditions || "{}"),
    createdAt: rule.createdAt?.toISOString?.() ?? rule.createdAt,
    updatedAt: rule.updatedAt?.toISOString?.() ?? rule.updatedAt,
    escalations: (rule.escalations || []).map((escalation: any) => ({
      ...escalation,
      conditions: JSON.parse(escalation.conditions || "{}"),
    })),
  };
}

function buildNotificationRuleWhere({
  category,
  enabled,
  search,
}: {
  category?: string | null;
  enabled?: string | null;
  search?: string | null;
}) {
  const where: Record<string, unknown> = {};

  if (category) where.category = category;
  if (enabled !== null && enabled !== undefined && enabled !== "all") {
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

function buildNotificationRuleOrderBy(
  sortField: string,
  sortOrder: "asc" | "desc",
): Prisma.NotificationRuleOrderByWithRelationInput {
  const direction: Prisma.SortOrder = sortOrder === "asc" ? "asc" : "desc";

  switch (sortField) {
    case "triggerType":
    case "category":
    case "priority":
    case "enabled":
    case "createdAt":
    case "name":
      return {
        [sortField]: direction,
      } as Prisma.NotificationRuleOrderByWithRelationInput;
    default:
      return { name: direction };
  }
}

export async function getNotificationRulePageData({
  page,
  pageSize,
  category,
  enabled,
  search,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  category?: string | null;
  enabled?: string | null;
  search?: string | null;
  sortField: string;
  sortOrder: "asc" | "desc";
}): Promise<NotificationRulePageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(10, pageSize));
  const where = buildNotificationRuleWhere({ category, enabled, search });
  const orderBy = buildNotificationRuleOrderBy(sortField, sortOrder);
  const skip = (safePage - 1) * safePageSize;

  return dbCache.get(
    `notificationRules:page:${JSON.stringify({
      page: safePage,
      pageSize: safePageSize,
      category: category || null,
      enabled: enabled || null,
      search: search || null,
      sortField,
      sortOrder,
    })}`,
    async () => {
      const [rules, total] = await Promise.all([
        prisma.notificationRule.findMany({
          where,
          orderBy,
          skip,
          take: safePageSize,
          include: {
            escalations: { orderBy: { level: "asc" } },
            _count: {
              select: {
                escalations: true,
              },
            },
          },
        }),
        prisma.notificationRule.count({ where }),
      ]);

      return {
        rules: rules.map(serializeNotificationRule),
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      };
    },
    NOTIFICATION_RULE_PAGE_TTL,
  );
}

export async function getNotificationRuleStats(): Promise<NotificationRuleStats> {
  return dbCache.get(
    "notificationRules:stats",
    async () => {
      const [totalRules, enabledRules, escalationRules] = await Promise.all([
        prisma.notificationRule.count(),
        prisma.notificationRule.count({ where: { enabled: true } }),
        prisma.notificationRule.count({ where: { escalateTo: { not: null } } }),
      ]);

      return {
        totalRules,
        enabledRules,
        disabledRules: totalRules - enabledRules,
        escalationRules,
      };
    },
    NOTIFICATION_RULE_STATS_TTL,
  );
}
