import { NextRequest } from "next/server";
import type { Session } from "next-auth";
import { Permissions, type Permission } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { noStoreJson, requireRecentReportSession } from "@/lib/report-security";
import { hasPermission } from "@/lib/rbac";
import { QUARTERS, type Quarter } from "@/lib/quarters";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";

type ReportSession = Session & {
  user: Session["user"] & {
    id: string;
    email?: string | null;
    role?: string | null;
    rememberMe?: boolean;
    trackedSessionId?: string | null;
  };
};

export const MAX_QUARTERLY_REPORT_BULK_ENTRIES = 500;

export async function requireQuarterlyReportAccess(
  req: NextRequest,
  permission: Permission = Permissions.REPORT_MANAGE,
  options: { fresh?: boolean; message?: string } = {},
): Promise<
  | { session: ReportSession; error?: never }
  | { error: Response; session?: never }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: noStoreJson({ error: "Unauthorized" }, { status: 401 }) };
  }

  if (!hasPermission(session.user as any, permission)) {
    return { error: noStoreJson({ error: "Forbidden" }, { status: 403 }) };
  }

  if (options.fresh) {
    const recentSessionError = await requireRecentReportSession(
      req,
      session as ReportSession,
    );
    if (recentSessionError) {
      return {
        error: options.message
          ? noStoreJson({ error: options.message }, { status: 403 })
          : recentSessionError,
      };
    }
  }

  return { session: session as ReportSession };
}

export async function logQuarterlyReportMutation(
  req: NextRequest,
  session: ReportSession,
  action: string,
  resource: string,
  resourceId?: string | number | null,
  metadata: Record<string, unknown> = {},
) {
  const { ipAddress, userAgent } = extractRequestInfo(req);
  await logActivity({
    userId: session.user.id,
    action,
    resource,
    resourceId:
      resourceId === null || resourceId === undefined
        ? undefined
        : String(resourceId),
    metadata: {
      role: session.user.role ?? null,
      email: session.user.email ?? null,
      ...metadata,
    },
    ipAddress,
    userAgent,
  });
}

export function normalizeQuarter(value: unknown): Quarter | null {
  const quarter = typeof value === "string" ? value.trim().toUpperCase() : "";
  return QUARTERS.includes(quarter as Quarter) ? (quarter as Quarter) : null;
}

export function normalizeReportYear(value: unknown) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1990 && year <= 2100 ? year : null;
}

export function normalizePositiveInt(value: unknown, max = 1_000_000) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : 0;
}

export function normalizeMonth(value: unknown) {
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
}

export function normalizeNullableReportText(value: unknown, maxLength = 500) {
  if (value === null || value === undefined) return null;
  const text = sanitizeString(String(value), maxLength);
  return text || null;
}

export function normalizeRequiredReportText(value: unknown, maxLength = 500) {
  return sanitizeString(String(value ?? ""), maxLength);
}

export function normalizeNumericId(value: unknown) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function normalizeEntryId(value: unknown) {
  return sanitizeId(String(value ?? ""));
}

export function enforceQuarterlyBulkLimit(entries: unknown[]) {
  if (entries.length <= MAX_QUARTERLY_REPORT_BULK_ENTRIES) return null;

  return noStoreJson(
    {
      error: `At most ${MAX_QUARTERLY_REPORT_BULK_ENTRIES} report entries can be saved at once.`,
    },
    { status: 413 },
  );
}
