import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import { getFourPsQuarterData } from "@/lib/four-ps-report-data";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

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
  const data = await getFourPsQuarterData({
    id: rq.id,
    quarter: rq.quarter,
    year: rq.year,
    label: rq.label,
  });

  return noStoreJson(data);
}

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
    agency,
    program,
    interventionType,
    location,
    dateConducted,
    beneficiariesServed,
    graduatingExitedServed,
  } = body ?? {};
  const normalizedQuarter = normalizeQuarter(quarter);
  const normalizedYear = normalizeReportYear(year);
  const payload = {
    agency: normalizeRequiredReportText(agency, 200),
    program: normalizeRequiredReportText(program, 300),
    interventionType: normalizeRequiredReportText(interventionType, 200),
    location: normalizeRequiredReportText(location, 300),
    dateConducted: normalizeRequiredReportText(dateConducted, 120),
    beneficiariesServed: normalizePositiveInt(beneficiariesServed),
    graduatingExitedServed:
      graduatingExitedServed != null
        ? normalizePositiveInt(graduatingExitedServed)
        : null,
  };

  if (
    !normalizedQuarter ||
    !normalizedYear ||
    !payload.agency ||
    !payload.program ||
    !payload.interventionType ||
    !payload.location ||
    !payload.dateConducted
  ) {
    return noStoreJson({ error: "Missing required fields" }, { status: 400 });
  }

  const rq = await getOrCreateReportQuarter(normalizedYear, normalizedQuarter);

  const entry = await prisma.qrFourPsEntry.create({
    data: {
      quarterId: rq.id,
      ...payload,
    },
  });

  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENTRY_CREATE",
    "quarterly-report",
    entry.id,
    {
      quarter: normalizedQuarter,
      year: normalizedYear,
    },
  );

  return noStoreJson(entry);
}
