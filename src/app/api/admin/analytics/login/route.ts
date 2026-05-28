/**
 * Login Analytics API
 *
 * Provides statistics on user authentication activities:
 * - Login counts (successful vs failed)
 * - MFA adoption rates
 * - Device and location breakdowns
 * - Security events (account locks, password resets)
 *
 * Access restricted to ADMIN and SUPER_ADMIN roles.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Require admin access.
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
      return NextResponse.json(
        { error: "Insufficient permissions" },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "7d";

    // Calculate date range
    const now = new Date();
    let startDate: Date;

    switch (range) {
      case "30d":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "90d":
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default: // 7d
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    }

    // Get total logins and unique users
    const loginStats = await prisma.userActivity.groupBy({
      by: ["userId"],
      where: {
        action: "LOGIN_SUCCESS",
        createdAt: {
          gte: startDate,
        },
      },
      _count: {
        id: true,
      },
    });

    const totalLogins = loginStats.reduce(
      (sum, stat) => sum + stat._count.id,
      0,
    );
    const uniqueUsers = loginStats.length;

    // Get failed attempts
    const failedAttempts = await prisma.userActivity.count({
      where: {
        action: "LOGIN_ATTEMPT",
        createdAt: {
          gte: startDate,
        },
      },
    });

    // Get MFA usage
    const mfaEnabledUsers = await prisma.user.count({
      where: {
        twoFactorEnabled: true,
        active: true,
      },
    });

    const totalActiveUsers = await prisma.user.count({
      where: {
        active: true,
      },
    });

    const mfaUsage =
      totalActiveUsers > 0
        ? Math.round((mfaEnabledUsers / totalActiveUsers) * 100)
        : 0;

    // Get average session duration (placeholder calculation)
    const avgSessionDuration = 45; // minutes

    // Get daily logins
    const dailyLogins = await prisma.$queryRaw`
      SELECT
        DATE(created_at) as date,
        COUNT(CASE WHEN action = 'LOGIN_SUCCESS' THEN 1 END) as logins,
        COUNT(CASE WHEN action = 'LOGIN_ATTEMPT' THEN 1 END) as failures
      FROM user_activities
      WHERE created_at >= ${startDate}
        AND action IN ('LOGIN_SUCCESS', 'LOGIN_ATTEMPT')
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    // Get top locations
    const topLocations = await prisma.userActivity.groupBy({
      by: ["ipAddress"],
      where: {
        action: "LOGIN_SUCCESS",
        createdAt: {
          gte: startDate,
        },
        ipAddress: {
          not: "unknown",
        },
      },
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: "desc",
        },
      },
      take: 5,
    });

    // Get device breakdown
    const deviceBreakdown = await prisma.userActivity.groupBy({
      by: ["userAgent"],
      where: {
        action: "LOGIN_SUCCESS",
        createdAt: {
          gte: startDate,
        },
      },
      _count: {
        id: true,
      },
    });

    // Process device breakdown
    const deviceStats = deviceBreakdown.reduce(
      (acc, item) => {
        const userAgent = item.userAgent || "unknown";
        let device = "Desktop";

        if (
          userAgent.toLowerCase().includes("mobile") ||
          userAgent.toLowerCase().includes("android")
        ) {
          device = "Mobile";
        } else if (
          userAgent.toLowerCase().includes("tablet") ||
          userAgent.toLowerCase().includes("ipad")
        ) {
          device = "Tablet";
        }

        acc[device] = (acc[device] || 0) + item._count.id;
        return acc;
      },
      {} as Record<string, number>,
    );

    const totalDeviceCount = Object.values(deviceStats).reduce(
      (sum, count) => sum + count,
      0,
    );
    const deviceBreakdownData = Object.entries(deviceStats).map(
      ([device, count]) => ({
        device,
        count,
        percentage: Math.round((count / totalDeviceCount) * 100),
      }),
    );

    // Get security events
    const securityEvents = await prisma.userActivity.groupBy({
      by: ["action"],
      where: {
        action: {
          in: [
            "MFA_ENABLED",
            "MFA_DISABLED",
            "PASSWORD_RESET_REQUESTED",
            "ACCOUNT_LOCKED",
          ],
        },
        createdAt: {
          gte: startDate,
        },
      },
      _count: {
        id: true,
      },
    });

    const securityEventsData = securityEvents.map((event) => ({
      type: event.action.replace(/_/g, " ").toLowerCase(),
      count: event._count.id,
      severity:
        event.action === "ACCOUNT_LOCKED"
          ? ("high" as const)
          : event.action === "PASSWORD_RESET_REQUESTED"
            ? ("medium" as const)
            : ("low" as const),
    }));

    // Get recent activity
    const recentActivity = await prisma.userActivity.findMany({
      where: {
        action: {
          in: ["LOGIN_SUCCESS", "LOGIN_ATTEMPT", "MFA_ENABLED"],
        },
        createdAt: {
          gte: new Date(now.getTime() - 24 * 60 * 60 * 1000), // Last 24 hours
        },
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 10,
    });

    const recentActivityData = recentActivity.map((activity) => ({
      user: activity.user?.name || activity.user?.email || "Unknown",
      action: activity.action.replace(/_/g, " ").toLowerCase(),
      time: new Date(activity.createdAt).toLocaleTimeString(),
      location: activity.ipAddress || "unknown",
      device: "Desktop", // Simplified for now
    }));

    const analytics = {
      totalLogins,
      uniqueUsers,
      failedAttempts,
      mfaUsage,
      avgSessionDuration,
      topLocations: topLocations.map((location, index) => ({
        location: `Location ${index + 1}`, // Simplified for privacy
        count: location._count.id,
      })),
      deviceBreakdown: deviceBreakdownData,
      dailyLogins: (dailyLogins as any[]).map((day: any) => ({
        date: new Date(day.date).toLocaleDateString(),
        logins: Number(day.logins),
        failures: Number(day.failures),
      })),
      securityEvents: securityEventsData,
      recentActivity: recentActivityData,
    };

    return NextResponse.json(analytics);
  } catch (error) {
    logger.error("Analytics fetch error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
