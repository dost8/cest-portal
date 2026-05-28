import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity, extractRequestInfo } from "@/lib/activity-logger";
import { resolveActiveAppSession } from "@/lib/session-auth";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";
import { exportHeaders } from "@/lib/export-security";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const activeSession = await resolveActiveAppSession(req, session);
  if (!activeSession)
    return NextResponse.json(
      { message: "Session revoked or expired" },
      { status: 401 },
    );

  try {
    const [user, activities, sessions] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          province: true,
          mobile: true,
          avatar: true,
          department: true,
          position: true,
          location: true,
          bio: true,
          linkedIn: true,
          theme: true,
          language: true,
          notifications: true,
          twoFactorEnabled: true,
          loginCount: true,
          lastLogin: true,
          emailVerified: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.userActivity.findMany({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          action: true,
          resource: true,
          resourceId: true,
          metadata: true,
          createdAt: true,
        },
      }),
      prisma.userSession.findMany({
        where: { userId: session.user.id },
        orderBy: { lastSeen: "desc" },
        take: 10,
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          isActive: true,
          createdAt: true,
          lastSeen: true,
        },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    // Compile export data
    const exportData = {
      user: withAvatarUrl(user),
      activities,
      sessions,
      exportedAt: new Date().toISOString(),
      exportVersion: "1.0",
    };

    // Create JSON file
    const jsonData = JSON.stringify(exportData, null, 2);
    const buffer = Buffer.from(jsonData, "utf-8");

    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Exported personal data",
      resource: "profile",
      ipAddress,
      userAgent,
    });

    return new NextResponse(buffer, {
      headers: {
        ...exportHeaders(
          "application/json",
          `my-data-${new Date().toISOString().split("T")[0]}.json`,
        ),
        "Content-Length": buffer.length.toString(),
      },
    });
  } catch (error) {
    logger.error("Export error:", error);
    return NextResponse.json(
      { message: "Failed to export data" },
      { status: 500 },
    );
  }
}
