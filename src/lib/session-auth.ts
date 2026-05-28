import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { extractRequestInfo, trackSession } from "@/lib/activity-logger";
import type { NextRequest } from "next/server";

type SessionWithTrackedId = Session & {
  user: Session["user"] & {
    rememberMe?: boolean;
    trackedSessionId?: string | null;
  };
};

export async function resolveActiveAppSession(
  req: NextRequest,
  session: SessionWithTrackedId,
) {
  const trackedSessionId = session.user.trackedSessionId;
  if (trackedSessionId) {
    return prisma.userSession.findFirst({
      where: {
        id: trackedSessionId,
        userId: session.user.id,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        lastSeen: true,
        reauthenticatedAt: true,
      },
    });
  }

  const { ipAddress, userAgent } = extractRequestInfo(req);
  const matchedSessionId = await trackSession({
    userId: session.user.id,
    ipAddress,
    userAgent,
    rememberMe: Boolean(session.user.rememberMe),
    createIfMissing: false,
  });

  if (!matchedSessionId) {
    return null;
  }

  return prisma.userSession.findFirst({
    where: {
      id: matchedSessionId,
      userId: session.user.id,
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      lastSeen: true,
      reauthenticatedAt: true,
    },
  });
}

export async function hasRecentActiveAppSession(
  req: NextRequest,
  session: SessionWithTrackedId,
  maxAgeMs = 15 * 60 * 1000,
) {
  const activeSession = await resolveActiveAppSession(req, session);
  if (!activeSession) return false;

  return Boolean(
    activeSession.reauthenticatedAt &&
      activeSession.reauthenticatedAt.getTime() >= Date.now() - maxAgeMs,
  );
}
