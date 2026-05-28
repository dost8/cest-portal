import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { invalidateUserCache } from "@/lib/db-cache";
import { revokeUserSessions } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import {
  normalizeUserId,
  wouldRemoveLastActiveAdmin,
} from "@/lib/user-management-security";

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const userId = normalizeUserId(params.id);
  if (!userId)
    return noStoreMutationJson({ message: "Invalid user id" }, { status: 400 });

  try {
    const session = await auth();
    if (!session)
      return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
    if (!hasPermission(session.user as any, Permissions.USER_MANAGE)) {
      return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
    }
    const staleSessionResponse = await requireRecentMutationSession(
      req,
      session as any,
      "Please sign in again before managing users.",
    );
    if (staleSessionResponse) return staleSessionResponse;

    if (userId === session.user.id) {
      return noStoreMutationJson(
        { message: "Cannot delete your own account" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return noStoreMutationJson(
        { message: "User not found" },
        { status: 404 },
      );
    }

    if (await wouldRemoveLastActiveAdmin(prisma, [userId])) {
      return noStoreMutationJson(
        { message: "Cannot delete the last active administrator." },
        { status: 400 },
      );
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        active: false,
        deleted: true,
        deletedAt: new Date(),
      },
    });
    await revokeUserSessions(userId);

    invalidateUserCache();
    await logSensitiveMutation(
      req,
      session as any,
      "USER_DELETE",
      "USER",
      userId,
      {
        targetEmail: user.email,
        targetRole: user.role,
        targetRoleId: user.roleId,
      },
    );

    return noStoreMutationJson({ message: "User deleted successfully" });
  } catch (error) {
    logger.error("Soft delete user error:", error);
    return noStoreMutationJson(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
