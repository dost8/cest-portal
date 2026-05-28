import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { format } from "date-fns";
import { Prisma } from "@prisma/client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { logger } from "@/lib/logger";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const from = new Date(searchParams.get("from") || "");
    const to = new Date(searchParams.get("to") || "");
    const channel = searchParams.get("channel") || "all";

    // Validate date range
    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      return NextResponse.json(
        { message: "Invalid date range" },
        { status: 400 },
      );
    }

    // Build where clause
    const where: any = {
      sentAt: {
        gte: from,
        lte: to,
      },
    };
    const scopedProvince = getScopedProvince(session.user as any);
    if (scopedProvince) {
      where.project = { province: scopedProvince };
    }

    if (channel !== "all") {
      where.channel = channel;
    }

    // Get basic counts
    const [total, sent, failed] = await Promise.all([
      prisma.notificationLog.count({ where }),
      prisma.notificationLog.count({
        where: { ...where, status: { in: ["sent", "delivered"] } },
      }),
      prisma.notificationLog.count({
        where: { ...where, status: { in: ["failed", "bounced"] } },
      }),
    ]);

    // Get channel breakdown
    const channelData = await prisma.notificationLog.groupBy({
      by: ["channel"],
      where,
      _count: { id: true },
    });

    const channelBreakdown = channelData.map((item) => ({
      channel: item.channel,
      count: item._count.id,
      percentage: total > 0 ? ((item._count.id / total) * 100).toFixed(1) : "0",
    }));

    // Get type breakdown
    const typeData = await prisma.notificationLog.groupBy({
      by: ["triggerType"],
      where,
      _count: { id: true },
    });

    const typeBreakdown = typeData.map((item) => ({
      type: item.triggerType,
      count: item._count.id,
      percentage: total > 0 ? ((item._count.id / total) * 100).toFixed(1) : "0",
    }));

    const trendFilters: Prisma.Sql[] = [
      Prisma.sql`n."sentAt" >= ${from}`,
      Prisma.sql`n."sentAt" <= ${to}`,
    ];
    if (channel !== "all")
      trendFilters.push(Prisma.sql`n."channel" = ${channel}`);
    if (scopedProvince)
      trendFilters.push(Prisma.sql`p."province" = ${scopedProvince}`);
    const trendWhere = Prisma.sql`WHERE ${Prisma.join(trendFilters, " AND ")}`;

    const [dailyRows, hourlyRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{ date: string; sent: bigint | number; failed: bigint | number }>
      >(Prisma.sql`
        SELECT
          to_char(n."sentAt" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS "date",
          COUNT(*) FILTER (WHERE n."status" IN ('sent', 'delivered'))::bigint AS "sent",
          COUNT(*) FILTER (WHERE n."status" IN ('failed', 'bounced'))::bigint AS "failed"
        FROM "NotificationLog" n
        LEFT JOIN "Project" p ON p."id" = n."projectId"
        ${trendWhere}
        GROUP BY "date"
        ORDER BY "date" ASC
      `),
      prisma.$queryRaw<
        Array<{ hour: number; sent: bigint | number; failed: bigint | number }>
      >(Prisma.sql`
        SELECT
          EXTRACT(HOUR FROM n."sentAt" AT TIME ZONE 'Asia/Manila')::int AS "hour",
          COUNT(*) FILTER (WHERE n."status" IN ('sent', 'delivered'))::bigint AS "sent",
          COUNT(*) FILTER (WHERE n."status" IN ('failed', 'bounced'))::bigint AS "failed"
        FROM "NotificationLog" n
        LEFT JOIN "Project" p ON p."id" = n."projectId"
        ${trendWhere}
        GROUP BY "hour"
        ORDER BY "hour" ASC
      `),
    ]);

    const dailyTrends = dailyRows.map((row) => ({
      date: format(new Date(`${row.date}T00:00:00`), "MMM d"),
      sent: Number(row.sent || 0),
      failed: Number(row.failed || 0),
    }));

    const hourlyTrends = hourlyRows.map((row) => ({
      hour: `${row.hour}:00`,
      sent: Number(row.sent || 0),
      failed: Number(row.failed || 0),
    }));

    const analyticsData = {
      totalNotifications: total,
      sentNotifications: sent,
      failedNotifications: failed,
      deliveryRate: total > 0 ? (sent / total) * 100 : 0,
      channelBreakdown,
      typeBreakdown,
      dailyTrends,
      hourlyTrends,
    };

    return NextResponse.json(analyticsData);
  } catch (error) {
    logger.error("Analytics fetch failed:", error);
    return NextResponse.json(
      { message: "Failed to fetch analytics data" },
      { status: 500 },
    );
  }
}
