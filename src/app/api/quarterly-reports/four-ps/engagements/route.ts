import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNullableReportText,
  normalizeQuarter,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

export async function POST(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const {
    quarter,
    year,
    activityName,
    objectiveDateVenue,
    issuesConcerns,
    actionsTaken,
  } = body ?? {};
  const normalizedQuarter = normalizeQuarter(quarter);
  const normalizedYear = normalizeReportYear(year);
  const normalizedActivityName = normalizeRequiredReportText(activityName, 300);

  if (!normalizedQuarter || !normalizedYear || !normalizedActivityName) {
    return noStoreJson(
      { error: "quarter, year, and activityName are required" },
      { status: 400 },
    );
  }

  const rq = await getOrCreateReportQuarter(normalizedYear, normalizedQuarter);

  const engagement = await prisma.qrFourPsEngagement.create({
    data: {
      quarterId: rq.id,
      activityName: normalizedActivityName,
      objectiveDateVenue: normalizeNullableReportText(objectiveDateVenue, 500),
      issuesConcerns: normalizeNullableReportText(issuesConcerns, 1000),
      actionsTaken: normalizeNullableReportText(actionsTaken, 1000),
    },
  });

  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENGAGEMENT_CREATE",
    "quarterly-report",
    engagement.id,
    {
      quarter: normalizedQuarter,
      year: normalizedYear,
    },
  );

  return noStoreJson(engagement);
}
