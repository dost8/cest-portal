import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  sendQuarterlyReportNotification,
  getQuarterDeadline,
} from "@/lib/quarterly-report-notifications";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

const sendQuarterlyReportNotificationSchema = z.object({
  quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]),
  year: z
    .number()
    .int()
    .min(2000)
    .max(new Date().getFullYear() + 5),
  notificationType: z.enum(["ensuing_quarter", "one_week_before"]),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 },
      );
    }

    if (
      !hasPermission(
        session.user as any,
        Permissions.PROJECT_NOTIFICATIONS_MANAGE,
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 },
      );
    }

    if (!(await hasRecentActiveAppSession(request, session))) {
      return NextResponse.json(
        {
          success: false,
          message: "Please sign in again before sending notifications.",
        },
        { status: 401 },
      );
    }

    const body = await request.json();
    const parsed = sendQuarterlyReportNotificationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Validation failed",
          errors: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { quarter, year, notificationType } = parsed.data;
    const deadline = getQuarterDeadline(year, quarter);
    const type = notificationType === "one_week_before" ? "reminder" : "urgent";
    const daysRemaining = notificationType === "one_week_before" ? 7 : 1;

    const result = await sendQuarterlyReportNotification(
      quarter,
      year,
      type,
      daysRemaining,
      deadline,
    );

    return NextResponse.json(result, {
      status: result.success ? 200 : 500,
    });
  } catch (error: any) {
    logger.error("Error sending quarterly report notification:", error);
    return NextResponse.json(
      {
        success: false,
        message: error.message || "Internal server error",
      },
      { status: 500 },
    );
  }
}
