import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { noStoreJson } from "@/lib/report-security";
import {
  enforceQuarterlyBulkLimit,
  logQuarterlyReportMutation,
  normalizeMonth,
  normalizeNullableReportText,
  normalizeNumericId,
  normalizePositiveInt,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

interface LgeEntry {
  projectId: number;
  month: number;
  activities: number;
  attendees: number;
  remarks?: string;
  issuesConcerns?: string;
  narrative?: string;
}

export async function POST(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const { year, entries } = (body ?? {}) as {
    year: number;
    entries: LgeEntry[];
  };
  const normalizedYear = normalizeReportYear(year);

  if (!normalizedYear || !entries || !Array.isArray(entries)) {
    return noStoreJson(
      { error: "year and entries array are required" },
      { status: 400 },
    );
  }
  const bulkLimitError = enforceQuarterlyBulkLimit(entries);
  if (bulkLimitError) return bulkLimitError;

  const normalizedEntries = entries.map((entry) => ({
    projectId: normalizeNumericId(entry.projectId),
    month: normalizeMonth(entry.month),
    activities: normalizePositiveInt(entry.activities),
    attendees: normalizePositiveInt(entry.attendees),
    remarks: normalizeNullableReportText(entry.remarks, 500),
    issuesConcerns: normalizeNullableReportText(entry.issuesConcerns, 1000),
    narrative: normalizeNullableReportText(entry.narrative, 2000),
  }));

  if (normalizedEntries.some((entry) => !entry.projectId || !entry.month)) {
    return noStoreJson(
      { error: "Each entry must include valid projectId and month values" },
      { status: 400 },
    );
  }

  const projectIds = Array.from(
    new Set(normalizedEntries.map((entry) => entry.projectId!)),
  );
  const existingProjects = await prisma.qrElcacProject.findMany({
    where: { id: { in: projectIds } },
    select: { id: true },
  });
  if (existingProjects.length !== projectIds.length) {
    return noStoreJson(
      { error: "One or more projects do not exist" },
      { status: 400 },
    );
  }

  const results = await prisma.$transaction(
    normalizedEntries.map((e) =>
      prisma.qrElcacLgeEntry.upsert({
        where: {
          projectId_year_month: {
            projectId: e.projectId!,
            year: normalizedYear,
            month: e.month!,
          },
        },
        update: {
          activities: e.activities,
          attendees: e.attendees,
          remarks: e.remarks,
          issuesConcerns: e.issuesConcerns,
          narrative: e.narrative,
        },
        create: {
          projectId: e.projectId!,
          year: normalizedYear,
          month: e.month!,
          activities: e.activities,
          attendees: e.attendees,
          remarks: e.remarks,
          issuesConcerns: e.issuesConcerns,
          narrative: e.narrative,
        },
      }),
    ),
  );

  invalidateQuarterlyReportCache("elcac");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_LGE_SAVE",
    "quarterly-report",
    null,
    {
      year: normalizedYear,
      entries: results.length,
    },
  );

  return noStoreJson({ saved: results.length });
}
