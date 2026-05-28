import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getQuarterlyReportNotificationSchedule } from "@/lib/quarterly-report-notifications";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";

export async function GET(request: NextRequest) {
  // Require authentication
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const yearParam = request.nextUrl.searchParams.get("year");
    const year = yearParam ? parseInt(yearParam) : new Date().getFullYear();

    if (isNaN(year) || year < 2020 || year > 2100) {
      return NextResponse.json({ error: "Invalid year" }, { status: 400 });
    }

    const schedule = await getQuarterlyReportNotificationSchedule(year);

    return NextResponse.json({
      success: true,
      year,
      schedule,
    });
  } catch (error: any) {
    logger.error("Error getting quarterly report schedule:", error);
    return NextResponse.json(
      {
        success: false,
        message: error.message || "Internal server error",
      },
      { status: 500 },
    );
  }
}
