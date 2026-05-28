import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import {
  getCestQuarterApiData,
  saveCestJobsGenerated,
  type CestJobsGeneratedRow,
} from "@/lib/cest-report-data";
import { noStoreJson } from "@/lib/report-security";
import {
  enforceQuarterlyBulkLimit,
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const quarter = normalizeQuarter(req.nextUrl.searchParams.get("quarter"));
  const year = normalizeReportYear(req.nextUrl.searchParams.get("year"));

  if (!quarter || !year) {
    return noStoreJson(
      { error: "quarter and year are required" },
      { status: 400 },
    );
  }

  const rq = await getOrCreateReportQuarter(year, quarter);
  const data = await getCestQuarterApiData({
    id: rq.id,
    quarter: rq.quarter,
    year: rq.year,
    label: rq.label,
  });

  return noStoreJson(data);
}

interface EntryPayload {
  kpiId: number;
  pstoId: number;
  value: number;
  male: number | null;
  female: number | null;
}

export async function POST(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const { quarter, year, entries } = (body ?? {}) as {
    quarter: string;
    year: number;
    entries: EntryPayload[];
    jobsGenerated?: CestJobsGeneratedRow[];
  };

  const normalizedQuarter = normalizeQuarter(quarter);
  const normalizedYear = normalizeReportYear(year);
  if (
    !normalizedQuarter ||
    !normalizedYear ||
    !entries ||
    !Array.isArray(entries)
  ) {
    return noStoreJson(
      { error: "quarter, year, and entries array are required" },
      { status: 400 },
    );
  }
  const bulkLimitError = enforceQuarterlyBulkLimit(entries);
  if (bulkLimitError) return bulkLimitError;

  const rq = await getOrCreateReportQuarter(normalizedYear, normalizedQuarter);
  const normalizedEntries = entries.map((entry) => ({
    kpiId: normalizeNumericId(entry.kpiId),
    pstoId: normalizeNumericId(entry.pstoId),
    value: normalizePositiveInt(entry.value),
    male: entry.male === null ? null : normalizePositiveInt(entry.male),
    female: entry.female === null ? null : normalizePositiveInt(entry.female),
  }));

  if (normalizedEntries.some((entry) => !entry.kpiId || !entry.pstoId)) {
    return noStoreJson(
      { error: "Each entry must include valid kpiId and pstoId values" },
      { status: 400 },
    );
  }

  const results = await prisma.$transaction(
    normalizedEntries.map((e) =>
      prisma.qrCestEntry.upsert({
        where: {
          quarterId_kpiId_pstoId: {
            quarterId: rq.id,
            kpiId: e.kpiId!,
            pstoId: e.pstoId!,
          },
        },
        update: {
          value: e.value,
          male: e.male,
          female: e.female,
        },
        create: {
          quarterId: rq.id,
          kpiId: e.kpiId!,
          pstoId: e.pstoId!,
          value: e.value,
          male: e.male,
          female: e.female,
        },
      }),
    ),
  );

  const jobsGenerated =
    body && typeof body === "object"
      ? (body as { jobsGenerated?: CestJobsGeneratedRow[] }).jobsGenerated
      : undefined;
  const jobsSaved = Array.isArray(jobsGenerated)
    ? await saveCestJobsGenerated(normalizedYear, jobsGenerated)
    : undefined;

  invalidateQuarterlyReportCache("cest");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_CEST_SAVE",
    "quarterly-report",
    rq.id,
    {
      quarter: normalizedQuarter,
      year: normalizedYear,
      entries: results.length,
      jobsSaved,
    },
  );

  return noStoreJson({ saved: results.length, jobsSaved });
}
