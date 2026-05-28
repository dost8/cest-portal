import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import { getEpahpQuarterData } from "@/lib/epahp-report-data";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNullableReportText,
  normalizeNumericId,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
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
  const data = await getEpahpQuarterData({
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
    programId,
    cboName,
    members,
    areaAddress,
    trainingTitle,
    amount,
    status,
    challenge,
    waysForward,
  } = body ?? {};
  const normalizedQuarter = normalizeQuarter(quarter);
  const normalizedYear = normalizeReportYear(year);
  const normalizedProgramId = normalizeNumericId(programId);

  if (!normalizedQuarter || !normalizedYear || !normalizedProgramId) {
    return noStoreJson(
      { error: "quarter, year, and programId are required" },
      { status: 400 },
    );
  }

  const rq = await getOrCreateReportQuarter(normalizedYear, normalizedQuarter);

  const maxEntry = await prisma.qrEpahpEntry.findFirst({
    where: { quarterId: rq.id, programId: normalizedProgramId },
    orderBy: { cboNumber: "desc" },
  });

  const nextCboNumber = (maxEntry?.cboNumber ?? 0) + 1;

  const entry = await prisma.qrEpahpEntry.create({
    data: {
      quarterId: rq.id,
      programId: normalizedProgramId,
      cboNumber: nextCboNumber,
      cboName: normalizeNullableReportText(cboName, 200),
      members: normalizePositiveInt(members),
      areaAddress: normalizeNullableReportText(areaAddress, 500),
      trainingTitle: normalizeNullableReportText(trainingTitle, 300),
      amount: normalizeNullableReportText(amount, 120) || "NA",
      status: normalizeNullableReportText(status, 120),
      challenge: normalizeNullableReportText(challenge, 1000),
      waysForward: normalizeNullableReportText(waysForward, 1000),
    },
  });

  invalidateQuarterlyReportCache("epahp");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_ENTRY_CREATE",
    "quarterly-report",
    entry.id,
    {
      quarter: normalizedQuarter,
      year: normalizedYear,
      programId: normalizedProgramId,
    },
  );

  return noStoreJson(entry);
}
