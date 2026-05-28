import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { trackSession, extractRequestInfo } from "@/lib/activity-logger";
import { ApiRouteError, handleRouteError } from "@/lib/api-route";
import { resolveActiveAppSession } from "@/lib/session-auth";

const HEARTBEAT_WRITE_INTERVAL_MS = 2 * 60 * 1000;

/**
 * POST /api/profile/heartbeat
 * Called by the client to keep the current session alive and update lastSeen.
 * Also creates a session record if none exists yet (e.g. user was already logged in when
 * the track-login endpoint was introduced).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const { ipAddress, userAgent } = extractRequestInfo(req);
    const activeTrackedSession = await resolveActiveAppSession(req, session);

    if (activeTrackedSession) {
      const now = new Date();
      const lastSeenAt = new Date(activeTrackedSession.lastSeen);
      const metadataChanged =
        (ipAddress && activeTrackedSession.ipAddress !== ipAddress) ||
        (userAgent && activeTrackedSession.userAgent !== userAgent);
      const shouldWriteHeartbeat =
        metadataChanged ||
        Number.isNaN(lastSeenAt.getTime()) ||
        now.getTime() - lastSeenAt.getTime() >= HEARTBEAT_WRITE_INTERVAL_MS;

      if (!shouldWriteHeartbeat) {
        return NextResponse.json({
          ok: true,
          sessionId: activeTrackedSession.id,
          skipped: true,
        });
      }

      await prisma.userSession.update({
        where: { id: activeTrackedSession.id },
        data: {
          lastSeen: now,
          ...(ipAddress && activeTrackedSession.ipAddress !== ipAddress
            ? { ipAddress }
            : {}),
          ...(userAgent && activeTrackedSession.userAgent !== userAgent
            ? { userAgent }
            : {}),
        },
      });
      return NextResponse.json({
        ok: true,
        sessionId: activeTrackedSession.id,
      });
    }

    if (session.user.trackedSessionId) {
      throw new ApiRouteError("Session revoked", { status: 401 });
    }

    // Legacy tokens may not include a tracked session id. Keep them alive by creating
    // an exact session record instead of guessing revocation from browser metadata.
    const createdSessionId = await trackSession({
      userId: session.user.id,
      ipAddress,
      userAgent,
      rememberMe: Boolean(session.user.rememberMe),
      createIfMissing: true,
    });

    return NextResponse.json({ ok: true, sessionId: createdSessionId });
  } catch (error) {
    return handleRouteError(req, error, "profile-heartbeat");
  }
}
