import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import { getFourPsQuarterData } from "@/lib/four-ps-report-data";
import {
  buildFourPsQuarterlyExcelBuffer,
  EXCEL_CONTENT_TYPE,
} from "@/lib/quarterly-report-excel";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const FOUR_PS_EXPORT_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const quarterId = normalizeNumericId(
    req.nextUrl.searchParams.get("quarterId"),
  );
  const quarterParam = normalizeQuarter(
    req.nextUrl.searchParams.get("quarter"),
  );
  const yearParam = normalizeReportYear(req.nextUrl.searchParams.get("year"));

  const quarter = quarterId
    ? await prisma.reportQuarter.findUnique({ where: { id: quarterId } })
    : quarterParam && yearParam
      ? await getOrCreateReportQuarter(yearParam, quarterParam)
      : null;

  if (!quarter) {
    return noStoreJson({ error: "Quarter not found" }, { status: 404 });
  }

  const data = await getFourPsQuarterData({
    id: quarter.id,
    quarter: quarter.quarter,
    year: quarter.year,
    label: quarter.label,
  });

  const buffer = await dbCache.get(
    `qr:fourPs:export:${quarter.id}`,
    () => buildFourPsQuarterlyExcelBuffer(data),
    FOUR_PS_EXPORT_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_EXCEL_EXPORT",
    "quarterly-report",
    quarter.id,
    {
      quarter: quarter.quarter,
      year: quarter.year,
    },
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: exportHeaders(
      EXCEL_CONTENT_TYPE,
      `4Ps-Report-${quarter.quarter}-${quarter.year}.xlsx`,
    ),
  });
}
