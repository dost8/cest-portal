import { prisma } from "@/lib/prisma";

export const NOTIFICATION_BELL_SEEN_AT_KEY = "notificationBellSeenAt";

function parseNotificationSettings(raw: unknown): Record<string, unknown> {
  try {
    const parsed =
      typeof raw === "string" ? JSON.parse(raw || "{}") : (raw ?? {});
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { ...(parsed as Record<string, unknown>) }
      : {};
  } catch {
    return {};
  }
}

export function getNotificationBellSeenAt(raw: unknown) {
  const settings = parseNotificationSettings(raw);
  const seenAt = settings[NOTIFICATION_BELL_SEEN_AT_KEY];
  return typeof seenAt === "string" && !Number.isNaN(new Date(seenAt).getTime())
    ? seenAt
    : null;
}

export async function getUserNotificationBellSeenAt(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notifications: true },
  });

  return getNotificationBellSeenAt(user?.notifications);
}

export async function setUserNotificationBellSeenAt(
  userId: string,
  seenAt: string,
) {
  const nextSeenAt = new Date(seenAt);
  if (Number.isNaN(nextSeenAt.getTime())) {
    throw new Error("Invalid seenAt value");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notifications: true },
  });
  const settings = parseNotificationSettings(user?.notifications);

  const currentSeenAt = getNotificationBellSeenAt(settings);
  if (
    currentSeenAt &&
    new Date(currentSeenAt).getTime() >= nextSeenAt.getTime()
  ) {
    return currentSeenAt;
  }

  const normalizedSeenAt = nextSeenAt.toISOString();
  await prisma.user.update({
    where: { id: userId },
    data: {
      notifications: JSON.stringify({
        ...settings,
        [NOTIFICATION_BELL_SEEN_AT_KEY]: normalizedSeenAt,
      }),
    },
  });

  return normalizedSeenAt;
}
