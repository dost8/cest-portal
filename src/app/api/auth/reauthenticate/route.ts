import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import {
  ApiRouteError,
  handleRouteError,
  parseJsonBody,
} from "@/lib/api-route";
import { getRateLimitStatus } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { decryptSecretValue } from "@/lib/secret-encryption";
import { resolveActiveAppSession } from "@/lib/session-auth";
import { verifyTOTP } from "@/lib/totp";

const REAUTH_WINDOW_MS = 15 * 60 * 1000;

const reauthenticateSchema = z.object({
  password: z.string().min(1).max(128),
  mfaCode: z.string().trim().optional().nullable(),
});

function noStoreJson(payload: unknown, init?: ResponseInit) {
  return NextResponse.json(payload, {
    ...init,
    headers: {
      ...(init?.headers ? Object.fromEntries(new Headers(init.headers)) : {}),
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const { ipAddress, userAgent } = extractRequestInfo(req);
    const rateLimit = await getRateLimitStatus(
      `user:${session.user.id}:ip:${ipAddress ?? "unknown"}`,
      {
        limit: 5,
        windowMs: REAUTH_WINDOW_MS,
        namespace: "auth:reauthenticate",
      },
    );

    if (!rateLimit.success) {
      return noStoreJson(
        {
          error: "Too many re-authentication attempts. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Limit": String(rateLimit.limit),
            "X-RateLimit-Remaining": String(rateLimit.remaining),
            "X-RateLimit-Reset": String(rateLimit.reset),
          },
        },
      );
    }

    const body = await parseJsonBody(req, reauthenticateSchema);
    const activeSession = await resolveActiveAppSession(req, session);
    if (!activeSession) {
      throw new ApiRouteError("Session revoked or expired", { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id, deleted: false },
      select: {
        id: true,
        password: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
      },
    });

    if (!user) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const passwordMatches = await bcrypt.compare(body.password, user.password);
    if (!passwordMatches) {
      throw new ApiRouteError("Invalid credentials", { status: 403 });
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const mfaCode = body.mfaCode?.trim() ?? "";
      if (!/^\d{6}$/.test(mfaCode)) {
        throw new ApiRouteError("MFA code is required", { status: 400 });
      }

      if (!verifyTOTP(decryptSecretValue(user.twoFactorSecret), mfaCode)) {
        throw new ApiRouteError("Invalid MFA code", { status: 403 });
      }
    }

    const reauthenticatedAt = new Date();
    await prisma.userSession.update({
      where: { id: activeSession.id },
      data: { reauthenticatedAt },
    });

    await logActivity({
      userId: session.user.id,
      action: "SESSION_REAUTHENTICATED",
      resource: "auth",
      ipAddress,
      userAgent,
    });

    return noStoreJson({
      success: true,
      reauthenticatedAt: reauthenticatedAt.toISOString(),
      expiresAt: new Date(
        reauthenticatedAt.getTime() + REAUTH_WINDOW_MS,
      ).toISOString(),
    });
  } catch (error) {
    return handleRouteError(req, error, "auth-reauthenticate");
  }
}
