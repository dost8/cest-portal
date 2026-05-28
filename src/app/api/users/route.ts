import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userFormSchema } from "@/lib/types";
import bcrypt from "bcryptjs";
import { invalidateUserCache } from "@/lib/db-cache";
import { resolveUserRoleAssignment } from "@/lib/role-assignment";
import { getUserPageData, getUserStatsData } from "@/lib/user-data";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeUserProfileInput } from "@/lib/user-management-security";

import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.USER_VIEW)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const [pageData, stats] = await Promise.all([
    getUserPageData({
      page: Math.max(1, parseInt(searchParams.get("page") || "1")),
      pageSize: Math.min(
        100,
        Math.max(10, parseInt(searchParams.get("pageSize") || "10")),
      ),
      search: searchParams.get("search"),
      role: searchParams.get("role"),
      status: searchParams.get("status"),
      province: searchParams.get("province"),
      sortField: searchParams.get("sort") || "role",
      sortOrder: searchParams.get("order") === "desc" ? "desc" : "asc",
    }),
    getUserStatsData(),
  ]);

  return NextResponse.json({
    ...pageData,
    stats,
  });
}

export async function POST(req: NextRequest) {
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

  const body = await req.json();
  const parsed = userFormSchema.safeParse(body);

  if (!parsed.success) {
    return noStoreMutationJson(
      { message: "Validation failed", errors: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = sanitizeUserProfileInput(parsed.data);
  if (!data.email || !data.name) {
    return noStoreMutationJson(
      { message: "Validation failed" },
      { status: 400 },
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
  });
  if (existing) {
    return noStoreMutationJson(
      { message: "A user with this email already exists" },
      { status: 409 },
    );
  }

  const hashedPassword = await bcrypt.hash(data.password, 12);
  const roleAssignment = await resolveUserRoleAssignment(prisma, {
    scopeRole: data.role,
    roleId: data.roleId,
    fallbackScopeRole: data.role,
  });

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashedPassword,
      role: roleAssignment.role,
      roleId: roleAssignment.roleId,
      province: data.province || null,
      mobile: data.mobile || null,
    },
  });

  invalidateUserCache();
  await logSensitiveMutation(
    req,
    session as any,
    "USER_CREATE",
    "USER",
    user.id,
    {
      targetEmail: user.email,
      targetRole: user.role,
      targetRoleId: user.roleId,
      targetProvince: user.province,
    },
  );

  return noStoreMutationJson(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      roleId: user.roleId,
    },
    { status: 201 },
  );
}
