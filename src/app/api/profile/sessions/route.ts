import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity, extractRequestInfo } from "@/lib/activity-logger";
import { resolveActiveAppSession } from "@/lib/session-auth";
import {
  ApiRouteError,
  handleRouteError,
  parseSearchParams,
} from "@/lib/api-route";

const sessionQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(25).optional().default(10),
  offset: z.coerce.number().int().min(0).optional().default(0),
  sessionId: z.string().min(1).optional(),
  sessionIds: z.string().optional(),
});

function parseUserAgent(ua?: string | null) {
  if (!ua)
    return { browser: "Unknown", os: "Unknown", device: "desktop" as const };

  let browser = "Unknown";
  let os = "Unknown";
  let device: "mobile" | "tablet" | "desktop" = "desktop";

  if (ua.includes("Edg/")) browser = "Microsoft Edge";
  else if (ua.includes("OPR/") || ua.includes("Opera")) browser = "Opera";
  else if (ua.includes("Brave")) browser = "Brave";
  else if (ua.includes("Vivaldi")) browser = "Vivaldi";
  else if (ua.includes("Chrome/") && !ua.includes("Chromium"))
    browser = "Google Chrome";
  else if (ua.includes("Firefox/")) browser = "Mozilla Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome")) browser = "Safari";
  else if (ua.includes("MSIE") || ua.includes("Trident"))
    browser = "Internet Explorer";

  if (ua.includes("Windows NT 10")) os = "Windows 10/11";
  else if (ua.includes("Windows NT 6.3")) os = "Windows 8.1";
  else if (ua.includes("Windows NT 6.1")) os = "Windows 7";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Linux")) os = "Linux";
  else if (ua.includes("CrOS")) os = "Chrome OS";

  if (ua.includes("Mobile") || ua.includes("Android") || ua.includes("iPhone"))
    device = "mobile";
  else if (ua.includes("iPad") || ua.includes("Tablet")) device = "tablet";

  return { browser, os, device };
}

async function requireActiveSession(request: NextRequest) {
  const session = await auth();
  if (!session) {
    throw new ApiRouteError("Unauthorized", { status: 401 });
  }

  const activeSession = await resolveActiveAppSession(request, session);
  if (!activeSession) {
    throw new ApiRouteError("Session revoked or expired", { status: 401 });
  }

  return { session, activeSession };
}

export async function GET(req: NextRequest) {
  try {
    const { session, activeSession } = await requireActiveSession(req);
    const { limit, offset } = parseSearchParams(
      new URL(req.url).searchParams,
      sessionQuerySchema,
    );
    const now = new Date();

    await prisma.userSession.updateMany({
      where: {
        userId: session.user.id,
        isActive: true,
        expiresAt: { lte: now },
      },
      data: { isActive: false },
    });

    const [sessions, total, activeCount] = await Promise.all([
      prisma.userSession.findMany({
        where: {
          userId: session.user.id,
          isActive: true,
          expiresAt: { gt: now },
        },
        orderBy: { lastSeen: "desc" },
        take: limit,
        skip: offset,
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          isActive: true,
          createdAt: true,
          expiresAt: true,
          lastSeen: true,
        },
      }),
      prisma.userSession.count({
        where: {
          userId: session.user.id,
          isActive: true,
          expiresAt: { gt: now },
        },
      }),
      prisma.userSession.count({
        where: {
          userId: session.user.id,
          isActive: true,
          expiresAt: { gt: now },
        },
      }),
    ]);

    const withCurrent = sessions.map((entry) => {
      const parsed = parseUserAgent(entry.userAgent);
      const isExpired = new Date(entry.expiresAt) <= now;

      return {
        ...entry,
        browser: parsed.browser,
        os: parsed.os,
        deviceType: parsed.device,
        isExpired,
        isActive: entry.isActive && !isExpired,
        isCurrent: entry.id === activeSession.id,
      };
    });

    return NextResponse.json({ sessions: withCurrent, total, activeCount });
  } catch (error) {
    return handleRouteError(req, error, "profile-sessions-fetch");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { session, activeSession } = await requireActiveSession(req);
    const { sessionId, sessionIds } = parseSearchParams(
      new URL(req.url).searchParams,
      sessionQuerySchema,
    );

    const targetIds = sessionIds
      ? sessionIds
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean)
      : sessionId
        ? [sessionId]
        : [];

    if (targetIds.length > 0) {
      await prisma.userSession.updateMany({
        where: {
          userId: session.user.id,
          id: { in: targetIds },
        },
        data: { isActive: false },
      });

      const { ipAddress, userAgent } = extractRequestInfo(req);
      await logActivity({
        userId: session.user.id,
        action: "Revoked session",
        resource: "session",
        resourceId: targetIds.join(","),
        ipAddress,
        userAgent,
      });
    } else {
      await prisma.userSession.updateMany({
        where: {
          userId: session.user.id,
          id: { not: activeSession.id },
        },
        data: { isActive: false },
      });

      const { ipAddress, userAgent } = extractRequestInfo(req);
      await logActivity({
        userId: session.user.id,
        action: "Revoked all other sessions",
        resource: "session",
        ipAddress,
        userAgent,
      });
    }

    return NextResponse.json({ message: "Sessions revoked successfully" });
  } catch (error) {
    return handleRouteError(req, error, "profile-sessions-delete");
  }
}
