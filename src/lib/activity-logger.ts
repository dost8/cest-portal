import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { logger } from "@/lib/logger";
import {
  deactivateExpiredUserSessions,
  pruneExcessActiveSessionsForUser,
} from "@/lib/session-maintenance";

function normalizeIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  if (ip === "::1") return "127.0.0.1";
  return ip;
}

export function extractHeadersInfo(headers: Headers) {
  const rawIp =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    null;

  const ipAddress = normalizeIp(rawIp);
  const userAgent = headers.get("user-agent") || null;
  return { ipAddress, userAgent };
}

export function extractRequestInfo(req: NextRequest) {
  const info = extractHeadersInfo(req.headers);
  return {
    ipAddress: info.ipAddress ?? normalizeIp((req as any).ip),
    userAgent: info.userAgent,
  };
}

export type ActivityType =
  | "CREATE_PROJECT"
  | "UPDATE_PROJECT"
  | "DELETE_PROJECT"
  | "USER_LOGIN"
  | "USER_LOGOUT"
  | "CREATE_USER"
  | "UPDATE_USER"
  | "GENERATE_REPORT"
  | "SYSTEM_EVENT";

interface LogActivityParams {
  userId: string;
  action: string;
  resource?: string;
  resourceId?: string;
  metadata?: Record<string, any>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function sanitizeMetadata(metadata: Record<string, any>): Record<string, any> {
  const sensitiveKeys = [
    "password",
    "token",
    "secret",
    "authorization",
    "cookie",
    "creditCard",
    "cvv",
  ];
  const sanitized: Record<string, any> = { ...metadata };

  for (const key in sanitized) {
    if (
      sensitiveKeys.some((sensitive) => key.toLowerCase().includes(sensitive))
    ) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof sanitized[key] === "object" && sanitized[key] !== null) {
      sanitized[key] = sanitizeMetadata(sanitized[key]);
    }
  }

  return sanitized;
}

export async function logActivity({
  userId,
  action,
  resource,
  resourceId,
  metadata,
  ipAddress,
  userAgent,
}: LogActivityParams) {
  try {
    await prisma.userActivity.create({
      data: {
        userId,
        action,
        resource,
        resourceId,
        metadata: metadata
          ? JSON.stringify(sanitizeMetadata(metadata))
          : undefined,
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    logger.error("Failed to log activity:", error);
  }
}

interface TrackSessionParams {
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createIfMissing?: boolean;
  rememberMe?: boolean;
  reauthenticated?: boolean;
}

export async function trackSession({
  userId,
  ipAddress,
  userAgent,
  createIfMissing = true,
  rememberMe = false,
  reauthenticated = false,
}: TrackSessionParams): Promise<string | null> {
  try {
    const now = new Date();
    await deactivateExpiredUserSessions(now);

    const expiresAt = rememberMe
      ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
      : new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const userAgentMatch = userAgent
      ? {
          OR: [{ userAgent }, { userAgent: null }],
        }
      : {};

    // Reuse the most recent compatible active session.
    const existingSession = await prisma.userSession.findFirst({
      where: {
        userId,
        isActive: true,
        expiresAt: { gt: now },
        ...userAgentMatch,
      },
      orderBy: { lastSeen: "desc" },
    });

    if (existingSession) {
      await prisma.userSession.update({
        where: { id: existingSession.id },
        data: {
          lastSeen: now,
          expiresAt,
          ...(reauthenticated ? { reauthenticatedAt: now } : {}),
          ...(ipAddress && existingSession.ipAddress !== ipAddress
            ? { ipAddress }
            : {}),
        },
      });
      await pruneExcessActiveSessionsForUser(userId, now);
      return existingSession.id;
    }

    if (!createIfMissing) {
      return null;
    }

    const token = `sess_${userId}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const session = await prisma.userSession.create({
      data: {
        userId,
        token,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        isActive: true,
        expiresAt,
        lastSeen: now,
        reauthenticatedAt: reauthenticated ? now : null,
      },
    });

    await pruneExcessActiveSessionsForUser(userId, now);
    return session.id;
  } catch (error) {
    logger.error("Failed to track session:", error);
    return null;
  }
}

export async function revokeUserSessions(userId: string) {
  try {
    await prisma.userSession.updateMany({
      where: {
        userId,
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });
  } catch (error) {
    logger.error("Failed to revoke user sessions:", error);
  }
}
