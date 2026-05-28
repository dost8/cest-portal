import "server-only";

import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

const DEFAULT_MAX_ACTIVE_SESSIONS_PER_USER = 10;

export interface SessionMaintenanceResult {
  expiredSessionsDeactivated: number;
  excessSessionsDeactivated: number;
  usersOverSessionLimit: number;
  maxActiveSessionsPerUser: number;
}

export function getMaxActiveSessionsPerUser() {
  const parsed = Number.parseInt(
    process.env.MAX_ACTIVE_SESSIONS_PER_USER || "",
    10,
  );
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_MAX_ACTIVE_SESSIONS_PER_USER;
}

export async function deactivateExpiredUserSessions(now = new Date()) {
  const result = await prisma.userSession.updateMany({
    where: {
      isActive: true,
      expiresAt: { lte: now },
    },
    data: {
      isActive: false,
    },
  });

  return result.count;
}

export async function pruneExcessActiveSessionsForUser(
  userId: string,
  now = new Date(),
  maxActiveSessions = getMaxActiveSessionsPerUser(),
) {
  const sessionsToDeactivate = await prisma.userSession.findMany({
    where: {
      userId,
      isActive: true,
      expiresAt: { gt: now },
    },
    orderBy: [{ lastSeen: "desc" }, { createdAt: "desc" }],
    skip: maxActiveSessions,
    select: {
      id: true,
    },
  });

  if (sessionsToDeactivate.length === 0) return 0;

  const result = await prisma.userSession.updateMany({
    where: {
      id: { in: sessionsToDeactivate.map((session) => session.id) },
    },
    data: {
      isActive: false,
    },
  });

  return result.count;
}

export async function pruneExcessActiveUserSessions(now = new Date()) {
  const maxActiveSessions = getMaxActiveSessionsPerUser();
  const groupedSessions = await prisma.userSession.groupBy({
    by: ["userId"],
    where: {
      isActive: true,
      expiresAt: { gt: now },
    },
    _count: {
      id: true,
    },
  });

  const usersOverLimit = groupedSessions.filter(
    (entry) => entry._count.id > maxActiveSessions,
  );

  let deactivatedCount = 0;
  for (const entry of usersOverLimit) {
    deactivatedCount += await pruneExcessActiveSessionsForUser(
      entry.userId,
      now,
      maxActiveSessions,
    );
  }

  return {
    usersOverSessionLimit: usersOverLimit.length,
    excessSessionsDeactivated: deactivatedCount,
    maxActiveSessionsPerUser: maxActiveSessions,
  };
}

export async function runSessionMaintenance(
  now = new Date(),
): Promise<SessionMaintenanceResult> {
  const expiredSessionsDeactivated = await deactivateExpiredUserSessions(now);
  const pruneResult = await pruneExcessActiveUserSessions(now);

  const result = {
    expiredSessionsDeactivated,
    ...pruneResult,
  };

  logger.info("User session maintenance completed", result);
  return result;
}
