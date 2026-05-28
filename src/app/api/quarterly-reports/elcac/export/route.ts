import { NextRequest, NextResponse } from "next/server";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { getElcacYearData } from "@/lib/elcac-data";
import { getElcacReportOptions } from "@/lib/quarterly-report-config";
import {
  buildElcacQuarterlyExcelBuffer,
  EXCEL_CONTENT_TYPE,
} from "@/lib/quarterly-report-excel";
import { noStoreJson } from "@/lib/report-security";
import { exportHeaders } from "@/lib/export-security";
import {
  logQuarterlyReportMutation,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

const ELCAC_EXPORT_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const yearParam = req.nextUrl.searchParams.get("year");
  const yr = normalizeReportYear(yearParam ?? new Date().getFullYear());

  if (!yr) {
    return noStoreJson(
      { error: "year must be a valid integer" },
      { status: 400 },
    );
  }

  const [data, reportOptions] = await Promise.all([
    getElcacYearData(yr),
    getElcacReportOptions(),
  ]);

  const buffer = await dbCache.get(
    `qr:elcac:export:${yr}`,
    () => buildElcacQuarterlyExcelBuffer(data, reportOptions),
    ELCAC_EXPORT_TTL,
  );

  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_EXCEL_EXPORT",
    "quarterly-report",
    null,
    {
      year: yr,
    },
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: exportHeaders(EXCEL_CONTENT_TYPE, `ELCAC-Report-${yr}.xlsx`),
  });
}
