import { NextRequest, NextResponse } from "next/server";
import { TrackingService } from "@/lib/tracking-service";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { code, remarks, location } = body;

    if (!code) {
      return NextResponse.json(
        { error: "Tracking code is required" },
        { status: 400 },
      );
    }

    const documentNo = parseTrackerQrPayload(String(code))?.documentNo;
    if (!documentNo) {
      return NextResponse.json(
        { error: "Tracking code is required" },
        { status: 400 },
      );
    }

    try {
      const result = await TrackingService.processScan({
        code: documentNo,
        userId: session.user.id,
        userName: session.user.name || session.user.email,
        remarks,
        location,
      });

      return NextResponse.json(result);
    } catch (error: any) {
      if (error.message === "Document not found") {
        return NextResponse.json(
          { error: "Document not found" },
          { status: 404 },
        );
      }
      if (error.message === "Workflow completed") {
        return NextResponse.json(
          { error: "Workflow already completed" },
          { status: 400 },
        );
      }
      throw error;
    }
  } catch (error) {
    logger.error("Tracking Scan Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
