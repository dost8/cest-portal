import type { PrismaClient } from "@prisma/client";
import { sanitizeEmail, sanitizeId, sanitizeString } from "@/lib/sanitize";

type UserClient = Pick<PrismaClient, "user">;

export const MAX_BULK_USER_MUTATION = 100;

export function normalizeUserId(value: string | null | undefined) {
  return sanitizeId(value || "");
}

export function normalizeUserIds(value: unknown, max = MAX_BULK_USER_MUTATION) {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value
        .map((id) => normalizeUserId(typeof id === "string" ? id : ""))
        .filter(Boolean),
    ),
  ).slice(0, max + 1);
}

export function sanitizeUserProfileInput<
  T extends { name?: string; email?: string; mobile?: string | null },
>(data: T) {
  return {
    ...data,
    ...(data.name !== undefined
      ? { name: sanitizeString(data.name, 100) }
      : {}),
    ...(data.email !== undefined ? { email: sanitizeEmail(data.email) } : {}),
    ...(data.mobile !== undefined && data.mobile !== null
      ? { mobile: sanitizeString(data.mobile, 20) }
      : {}),
  };
}

export async function wouldRemoveLastActiveAdmin(
  client: UserClient,
  userIds: string[],
) {
  const targetAdminCount = await client.user.count({
    where: {
      id: { in: userIds },
      role: "ADMIN",
      active: true,
      deleted: false,
    },
  });

  if (targetAdminCount === 0) return false;

  const remainingAdminCount = await client.user.count({
    where: {
      id: { notIn: userIds },
      role: "ADMIN",
      active: true,
      deleted: false,
    },
  });

  return remainingAdminCount === 0;
}
