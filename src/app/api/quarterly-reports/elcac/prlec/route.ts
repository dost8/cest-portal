import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { noStoreJson } from "@/lib/report-security";
import {
  enforceQuarterlyBulkLimit,
  logQuarterlyReportMutation,
  normalizeMonth,
  normalizeNumericId,
  normalizePositiveInt,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

interface PrlecEntry {
  projectId: number;
  month: number;
  beneficiaries: number;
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
    entries: PrlecEntry[];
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
    beneficiaries: normalizePositiveInt(entry.beneficiaries),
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
      prisma.qrElcacPrlecEntry.upsert({
        where: {
          projectId_year_month: {
            projectId: e.projectId!,
            year: normalizedYear,
            month: e.month!,
          },
        },
        update: {
          beneficiaries: e.beneficiaries,
        },
        create: {
          projectId: e.projectId!,
          year: normalizedYear,
          month: e.month!,
          beneficiaries: e.beneficiaries,
        },
      }),
    ),
  );

  invalidateQuarterlyReportCache("elcac");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_PRLEC_SAVE",
    "quarterly-report",
    null,
    {
      year: normalizedYear,
      entries: results.length,
    },
  );

  return noStoreJson({ saved: results.length });
}
