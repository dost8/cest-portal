export const notificationTriggerLabels: Record<string, string> = {
  SEMESTRAL_DEADLINE: "1st semestral report is due soon",
  SEMESTRAL_OVERDUE: "1st semestral report is overdue",
  SEMESTRAL_REPORTING_DEADLINE: "2nd semestral report is due soon",
  SEMESTRAL_REPORTING_OVERDUE: "2nd semestral report is overdue",
  LIQUIDATION_DEADLINE: "Liquidation report is due soon",
  LIQUIDATION_OVERDUE: "Liquidation report is overdue",
  LIQUIDATION_STATUS_CHANGE: "Liquidation status has changed",
  FUND_RELEASE: "Funds have been released",
  TIMELINE_EXPIRY: "Project timeline is ending soon",
  TIMELINE_EXPIRED: "Project timeline has ended",
  EXTENSION_REMINDER: "Extension reminder is due",
  EXTENSION_SUBMISSION_DUE: "Extension submission target is due",
  EXTENSION_PROCESSING_WINDOW: "Extension processing window has started",
  FUNDING_RENEWAL_REMINDER: "Renewal of funding reminder is due",
  CONTINUED_FUNDING_SUBMISSION_DUE:
    "Continued funding submission target is due",
  QUARTERLY_REPORT_DEADLINE: "Quarterly report is due soon",
  QUARTERLY_REPORT_URGENT: "Quarterly report is due very soon",
  DONATION_DUE: "Donation status needs attention",
};

export const supportedNotificationTriggerTypes = [
  "SEMESTRAL_DEADLINE",
  "SEMESTRAL_OVERDUE",
  "SEMESTRAL_REPORTING_DEADLINE",
  "SEMESTRAL_REPORTING_OVERDUE",
  "LIQUIDATION_DEADLINE",
  "LIQUIDATION_OVERDUE",
  "FUND_RELEASE",
  "TIMELINE_EXPIRY",
  "TIMELINE_EXPIRED",
  "EXTENSION_REMINDER",
  "EXTENSION_SUBMISSION_DUE",
  "EXTENSION_PROCESSING_WINDOW",
  "FUNDING_RENEWAL_REMINDER",
  "CONTINUED_FUNDING_SUBMISSION_DUE",
  "QUARTERLY_REPORT_DEADLINE",
  "QUARTERLY_REPORT_URGENT",
] as const;

export const validNotificationPriorities = new Set([
  "critical",
  "high",
  "medium",
  "low",
]);
export const validNotificationCategories = new Set([
  "deadlines",
  "overdue",
  "confirmations",
  "general",
]);

export function isSupportedNotificationTriggerType(triggerType: string) {
  return supportedNotificationTriggerTypes.includes(
    triggerType as (typeof supportedNotificationTriggerTypes)[number],
  );
}

export function normalizeNotificationTriggerType(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function isValidTimeZone(timeZone: unknown) {
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;

  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function validateNotificationRuleInput(data: {
  triggerType?: unknown;
  timezone?: unknown;
}) {
  const triggerType = normalizeNotificationTriggerType(data.triggerType);
  if (!triggerType) {
    return { ok: false as const, message: "Trigger type is required" };
  }
  if (!isSupportedNotificationTriggerType(triggerType)) {
    return {
      ok: false as const,
      message: `Unsupported trigger type "${triggerType}"`,
    };
  }

  const timezone =
    typeof data.timezone === "string" && data.timezone.trim()
      ? data.timezone.trim()
      : "Asia/Manila";
  if (!isValidTimeZone(timezone)) {
    return { ok: false as const, message: `Invalid timezone "${timezone}"` };
  }

  return {
    ok: true as const,
    triggerType,
    timezone,
  };
}
