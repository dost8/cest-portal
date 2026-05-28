import { NextRequest } from "next/server";
import { Permissions } from "@/config/permissions";
import { getElcacYearData } from "@/lib/elcac-data";
import { noStoreJson } from "@/lib/report-security";
import {
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

export async function GET(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const yearParam = req.nextUrl.searchParams.get("year");

  if (!yearParam) {
    return noStoreJson({ error: "year is required" }, { status: 400 });
  }

  const year = normalizeReportYear(yearParam);
  if (!year) {
    return noStoreJson(
      { error: "year must be a valid integer" },
      { status: 400 },
    );
  }

  const data = await getElcacYearData(year);
  return noStoreJson(data);
}
