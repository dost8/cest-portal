import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { bulkUserOperationSchema } from "@/lib/types";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { resolveUserRoleAssignment } from "@/lib/role-assignment";
import { invalidateUserCache } from "@/lib/db-cache";
import { revokeUserSessions } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import {
  MAX_BULK_USER_MUTATION,
  normalizeUserIds,
  wouldRemoveLastActiveAdmin,
} from "@/lib/user-management-security";

export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const userIds = normalizeUserIds(body.userIds);
    if (userIds.length === 0) {
      return noStoreMutationJson(
        { message: "At least one user must be selected" },
        { status: 400 },
      );
    }
    if (userIds.length > MAX_BULK_USER_MUTATION) {
      return noStoreMutationJson(
        {
          message: `Bulk user operations are limited to ${MAX_BULK_USER_MUTATION} users.`,
        },
        { status: 400 },
      );
    }

    const { operation } = body;
    const role =
      typeof body.role === "string" && body.role.trim()
        ? body.role.trim()
        : undefined;
    const roleId =
      typeof body.roleId === "string" && body.roleId.trim()
        ? body.roleId.trim()
        : undefined;

    const parsed = bulkUserOperationSchema.safeParse({
      userIds,
      operation,
      role,
      roleId,
    });
    if (!parsed.success) {
      return noStoreMutationJson(
        { message: "Validation failed", errors: parsed.error.flatten() },
        { status: 400 },
      );
    }

    let updateData: any = {};
    const currentUserAffected = parsed.data.userIds.includes(session.user.id);

    if (
      currentUserAffected &&
      ["delete", "deactivate", "role_change"].includes(parsed.data.operation)
    ) {
      return noStoreMutationJson(
        {
          message:
            "You cannot change your own active status or access role in a bulk operation",
        },
        { status: 400 },
      );
    }

    switch (parsed.data.operation) {
      case "activate":
        updateData = { active: true, deleted: false, deletedAt: null };
        break;
      case "deactivate":
        if (await wouldRemoveLastActiveAdmin(prisma, parsed.data.userIds)) {
          return noStoreMutationJson(
            { message: "Cannot deactivate the last active administrator." },
            { status: 400 },
          );
        }
        updateData = { active: false };
        break;
      case "delete":
        if (await wouldRemoveLastActiveAdmin(prisma, parsed.data.userIds)) {
          return noStoreMutationJson(
            { message: "Cannot delete the last active administrator." },
            { status: 400 },
          );
        }
        updateData = { deleted: true, deletedAt: new Date(), active: false };
        break;
      case "role_change":
        if (!role && !roleId) {
          return noStoreMutationJson(
            {
              message:
                "A scope role or access profile is required for role change",
            },
            { status: 400 },
          );
        }
        {
          const targetUsers = await prisma.user.findMany({
            where: { id: { in: parsed.data.userIds } },
            select: {
              id: true,
              role: true,
              roleId: true,
              active: true,
              deleted: true,
            },
          });

          const assignments: Array<{
            user: (typeof targetUsers)[number];
            roleAssignment: Awaited<
              ReturnType<typeof resolveUserRoleAssignment>
            >;
          }> = [];
          for (const user of targetUsers) {
            const roleAssignment = await resolveUserRoleAssignment(prisma, {
              scopeRole: role ?? user.role,
              roleId,
              fallbackScopeRole: user.role as any,
            });
            assignments.push({ user, roleAssignment });
          }

          const adminRemovalIds = assignments
            .filter(
              ({ user, roleAssignment }) =>
                user.role === "ADMIN" &&
                user.active &&
                !user.deleted &&
                roleAssignment.role !== "ADMIN",
            )
            .map(({ user }) => user.id);

          if (
            adminRemovalIds.length > 0 &&
            (await wouldRemoveLastActiveAdmin(prisma, adminRemovalIds))
          ) {
            return noStoreMutationJson(
              {
                message:
                  "Cannot remove access from the last active administrator.",
              },
              { status: 400 },
            );
          }

          await prisma.$transaction(async (tx) => {
            for (const { user, roleAssignment } of assignments) {
              await tx.user.update({
                where: { id: user.id },
                data: {
                  role: roleAssignment.role,
                  roleId: roleAssignment.roleId,
                },
              });
            }
          });

          await Promise.all(
            targetUsers.map((user) => revokeUserSessions(user.id)),
          );

          invalidateUserCache();
          await logSensitiveMutation(
            req,
            session as any,
            "USER_BULK_ROLE_CHANGE",
            "USER",
            null,
            {
              count: targetUsers.length,
              requestedRole: role ?? null,
              requestedRoleId: roleId ?? null,
              affectedUserIds: targetUsers.map((user) => user.id),
            },
          );

          return noStoreMutationJson({
            message: "Bulk operation completed",
            updated: targetUsers.length,
            currentUserAccessChanged: currentUserAffected,
          });
        }
      default:
        return noStoreMutationJson(
          { message: "Invalid operation" },
          { status: 400 },
        );
    }

    const result = await prisma.user.updateMany({
      where: { id: { in: parsed.data.userIds } },
      data: updateData,
    });

    if (
      parsed.data.operation === "deactivate" ||
      parsed.data.operation === "delete"
    ) {
      await Promise.all(
        parsed.data.userIds.map((userId: string) => revokeUserSessions(userId)),
      );
    }

    invalidateUserCache();
    await logSensitiveMutation(
      req,
      session as any,
      `USER_BULK_${parsed.data.operation.toUpperCase()}`,
      "USER",
      null,
      {
        count: result.count,
        affectedUserIds: parsed.data.userIds,
      },
    );

    return noStoreMutationJson({
      message: "Bulk operation completed",
      updated: result.count,
      currentUserDeactivated:
        currentUserAffected &&
        (parsed.data.operation === "deactivate" ||
          parsed.data.operation === "delete"),
    });
  } catch (error) {
    logger.error("POST /api/users/bulk error:", error);
    return noStoreMutationJson(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
