import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  getNotificationLogPageData,
  getNotificationLogStats,
} from "@/lib/notification-log-data";
import { logger } from "@/lib/logger";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const includeStats = searchParams.get("includeStats") !== "false";
  const inAppOnly = searchParams.get("audience") === "inApp";
  const viewer = {
    id: session.user.id,
    role: session.user.role,
    province: session.user.province ?? null,
    email: session.user.email ?? null,
  };
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  const pageSize = Math.min(
    100,
    Math.max(10, parseInt(searchParams.get("pageSize") || "10")),
  );

  try {
    const pageData = await getNotificationLogPageData({
      viewer: {
        id: viewer.id,
        role: viewer.role,
        province: viewer.province,
        email: viewer.email,
      },
      page,
      pageSize,
      search: searchParams.get("search"),
      province: searchParams.get("province"),
      type: searchParams.get("type"),
      channel: searchParams.get("channel"),
      status: searchParams.get("status"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      sortField: searchParams.get("sort") || "sentAt",
      sortOrder: searchParams.get("order") === "asc" ? "asc" : "desc",
      inAppOnly,
    });

    if (!includeStats) {
      return NextResponse.json(pageData);
    }

    const stats = await getNotificationLogStats({
      viewer: {
        id: viewer.id,
        role: viewer.role,
        province: viewer.province,
        email: viewer.email,
      },
      search: searchParams.get("search"),
      province: searchParams.get("province"),
      type: searchParams.get("type"),
      channel: searchParams.get("channel"),
      status: searchParams.get("status"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      inAppOnly,
    });

    return NextResponse.json({
      ...pageData,
      stats,
    });
  } catch (error) {
    if (!includeStats) {
      logger.warn("Failed to load notification bell API data", error);

      return NextResponse.json({
        notifications: [],
        total: 0,
        page,
        pageSize,
        totalPages: 1,
      });
    }

    logger.error("Failed to load notifications API data", error);

    return NextResponse.json(
      { message: "Failed to load notifications" },
      { status: 500 },
    );
  }
}
