import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { resolveUserRoleAssignment } from "@/lib/role-assignment";
import { invalidateUserCache } from "@/lib/db-cache";
import { revokeUserSessions } from "@/lib/activity-logger";
import { portalUserRoles, provinces } from "@/lib/types";
import { z } from "zod";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import {
  normalizeUserId,
  sanitizeUserProfileInput,
  wouldRemoveLastActiveAdmin,
} from "@/lib/user-management-security";

import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

const userUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  province: z.enum(provinces).nullable().optional(),
  mobile: z
    .union([
      z.string().regex(/^09[0-9]{2}-[0-9]{3}-[0-9]{4}$/),
      z.literal(""),
      z.null(),
    ])
    .optional(),
  active: z.boolean().optional(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .regex(/[^A-Za-z0-9]/)
    .optional(),
  role: z.enum(portalUserRoles).optional(),
  roleId: z.union([z.string().min(1), z.literal(""), z.null()]).optional(),
});

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const userId = normalizeUserId(params.id);
  if (!userId)
    return noStoreMutationJson({ message: "Invalid user id" }, { status: 400 });

  const session = await auth();
  if (!session || !session.user)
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

  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing)
    return noStoreMutationJson({ message: "User not found" }, { status: 404 });

  const body = await req.json();
  const parsed = userUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return noStoreMutationJson(
      { message: "Validation failed", errors: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = sanitizeUserProfileInput(parsed.data);
  if (parsed.data.email !== undefined && !data.email) {
    return noStoreMutationJson(
      { message: "Validation failed" },
      { status: 400 },
    );
  }

  const updateData: Record<string, unknown> = {};
  const roleChanged = data.role !== undefined && data.role !== existing.role;
  const roleProfileChanged =
    data.roleId !== undefined && (data.roleId || null) !== existing.roleId;
  const accessChanged = roleChanged || roleProfileChanged;

  if (userId === session.user.id && (data.active === false || accessChanged)) {
    return noStoreMutationJson(
      { message: "You cannot change your own active status or access role." },
      { status: 400 },
    );
  }

  if (data.email && data.email !== existing.email) {
    const emailInUse = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (emailInUse) {
      return noStoreMutationJson(
        { message: "A user with this email already exists" },
        { status: 409 },
      );
    }
  }

  if (data.name !== undefined) updateData.name = data.name;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.province !== undefined) updateData.province = data.province;
  if (data.mobile !== undefined) updateData.mobile = data.mobile || null;
  if (data.active !== undefined) updateData.active = data.active;
  if (data.password) {
    updateData.password = await bcrypt.hash(data.password, 12);
  }

  if (data.role !== undefined || data.roleId !== undefined) {
    const roleAssignment = await resolveUserRoleAssignment(prisma, {
      scopeRole: data.role ?? existing.role,
      roleId: data.roleId || undefined,
      fallbackScopeRole: existing.role as any,
    });
    updateData.role = roleAssignment.role;
    updateData.roleId = roleAssignment.roleId;
  }

  const resultingRole =
    (updateData.role as string | undefined) ?? existing.role;
  const resultingActive =
    (updateData.active as boolean | undefined) ?? existing.active;
  const removesAdminAccess =
    existing.role === "ADMIN" &&
    existing.active &&
    !existing.deleted &&
    (resultingRole !== "ADMIN" || !resultingActive);

  if (
    removesAdminAccess &&
    (await wouldRemoveLastActiveAdmin(prisma, [userId]))
  ) {
    return noStoreMutationJson(
      { message: "Cannot remove access from the last active administrator." },
      { status: 400 },
    );
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: updateData as any,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      roleId: true,
      userRole: {
        select: {
          id: true,
          name: true,
          isSystem: true,
        },
      },
      province: true,
      active: true,
    },
  });

  if (!user.active) {
    await revokeUserSessions(user.id);
  }
  if (accessChanged) {
    await revokeUserSessions(user.id);
  }

  invalidateUserCache();
  await logSensitiveMutation(
    req,
    session as any,
    "USER_UPDATE",
    "USER",
    user.id,
    {
      targetEmail: user.email,
      targetRole: user.role,
      targetRoleId: user.roleId,
      targetActive: user.active,
      changedFields: Object.keys(updateData).filter(
        (field) => field !== "password",
      ),
      passwordChanged: Boolean(updateData.password),
    },
  );

  return noStoreMutationJson({
    ...user,
    currentUserDeactivated: !user.active && userId === session.user.id,
    currentUserAccessChanged: accessChanged && userId === session.user.id,
  });
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const userId = normalizeUserId(params.id);
  if (!userId)
    return noStoreMutationJson({ message: "Invalid user id" }, { status: 400 });

  const session = await auth();
  if (!session || !session.user)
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

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target)
    return noStoreMutationJson({ message: "User not found" }, { status: 404 });

  if (await wouldRemoveLastActiveAdmin(prisma, [userId])) {
    return noStoreMutationJson(
      { message: "Cannot delete the last active administrator." },
      { status: 400 },
    );
  }

  await prisma.user.update({
    where: { id: userId },
    data: { deleted: true, deletedAt: new Date(), active: false },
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
      targetEmail: target.email,
      targetRole: target.role,
      targetRoleId: target.roleId,
    },
  );

  return noStoreMutationJson({ message: "User deleted" });
}
