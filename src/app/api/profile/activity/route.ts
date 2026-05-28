import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveActiveAppSession } from "@/lib/session-auth";
import {
  ApiRouteError,
  handleRouteError,
  parseSearchParams,
} from "@/lib/api-route";

const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const activeSession = await resolveActiveAppSession(req, session);
    if (!activeSession) {
      throw new ApiRouteError("Session revoked or expired", { status: 401 });
    }

    const { limit, offset } = parseSearchParams(
      new URL(req.url).searchParams,
      activityQuerySchema,
    );

    const activities = await prisma.userActivity.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      select: {
        id: true,
        action: true,
        resource: true,
        resourceId: true,
        metadata: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    });

    const total = await prisma.userActivity.count({
      where: { userId: session.user.id },
    });

    return NextResponse.json({
      activities,
      total,
      hasMore: offset + limit < total,
    });
  } catch (error) {
    return handleRouteError(req, error, "profile-activity-fetch");
  }
}
