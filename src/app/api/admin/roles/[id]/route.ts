import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { invalidateRoleCache, invalidateUserCache } from "@/lib/db-cache";
import { syncPermissionCatalog } from "@/lib/permission-catalog";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

const validPermissionActions = new Set<string>(Object.values(Permissions));
const DISABLED_PORTAL_ROLE_NAMES = new Set(["PROJECT_LEADER"]);

function normalizeRoleName(name: unknown) {
  return typeof name === "string" ? name.trim() : "";
}

function isDisabledPortalRoleName(name: string) {
  return DISABLED_PORTAL_ROLE_NAMES.has(name.toUpperCase());
}

function parsePermissionActions(permissions: unknown) {
  if (!Array.isArray(permissions)) return [];

  return Array.from(
    new Set(
      permissions.filter(
        (permission): permission is string => typeof permission === "string",
      ),
    ),
  );
}

function getInvalidPermissionActions(permissions: string[]) {
  return permissions.filter(
    (permission) => !validPermissionActions.has(permission),
  );
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();

  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const role = await prisma.role.findUnique({
      where: { id: params.id },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: { users: true },
        },
      },
    });

    if (!role || isDisabledPortalRoleName(role.name)) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    const formattedRole = {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      userCount: role._count.users,
      permissions: role.permissions.map((p) => p.permission.action),
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };

    return NextResponse.json(formattedRole);
  } catch (error) {
    logger.error("Failed to fetch role:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();

  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await hasRecentActiveAppSession(req, session))) {
    return NextResponse.json(
      { error: "Please sign in again before changing roles." },
      { status: 401 },
    );
  }

  try {
    const body = await req.json();
    const requestedName = normalizeRoleName(body.name);
    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : body.description;
    const permissions = parsePermissionActions(body.permissions);

    const role = await prisma.role.findUnique({
      where: { id: params.id },
    });

    if (!role || isDisabledPortalRoleName(role.name)) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    if (role.isSystem) {
      return NextResponse.json(
        { error: "System roles are managed by the application" },
        { status: 403 },
      );
    }

    if (!requestedName) {
      return NextResponse.json(
        { error: "Role name is required" },
        { status: 400 },
      );
    }

    if (isDisabledPortalRoleName(requestedName)) {
      return NextResponse.json(
        {
          error:
            "Project Leader is a project contact only and cannot access the portal",
        },
        { status: 400 },
      );
    }

    const existingRole = await prisma.role.findFirst({
      where: {
        name: requestedName,
        NOT: { id: params.id },
      },
      select: { id: true },
    });

    if (existingRole) {
      return NextResponse.json(
        { error: "Role already exists" },
        { status: 409 },
      );
    }

    if (permissions.length === 0) {
      return NextResponse.json(
        { error: "Select at least one permission" },
        { status: 400 },
      );
    }

    const invalidPermissions = getInvalidPermissionActions(permissions);
    if (invalidPermissions.length > 0) {
      return NextResponse.json(
        { error: "Invalid permissions selected", invalidPermissions },
        { status: 400 },
      );
    }

    // Update role and permissions in transaction
    const updatedRole = await prisma.$transaction(async (tx) => {
      await syncPermissionCatalog(tx);

      // 1. Update Role details
      const updated = await tx.role.update({
        where: { id: params.id },
        data: {
          name: role.isSystem ? role.name : requestedName,
          description,
        },
      });

      // 2. Update Permissions if provided
      await tx.rolePermission.deleteMany({
        where: { roleId: params.id },
      });

      const permissionRecords = await tx.permission.findMany({
        where: { action: { in: permissions } },
      });

      const rolePermissionsData = permissionRecords.map((p) => ({
        roleId: params.id,
        permissionId: p.id,
      }));

      if (rolePermissionsData.length > 0) {
        await tx.rolePermission.createMany({
          data: rolePermissionsData,
        });
      }

      return updated;
    });

    invalidateRoleCache();
    invalidateUserCache();

    return NextResponse.json(updatedRole);
  } catch (error) {
    logger.error("Failed to update role:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();

  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await hasRecentActiveAppSession(req, session))) {
    return NextResponse.json(
      { error: "Please sign in again before changing roles." },
      { status: 401 },
    );
  }

  try {
    const role = await prisma.role.findUnique({
      where: { id: params.id },
      include: {
        _count: {
          select: { users: true },
        },
      },
    });

    if (!role || isDisabledPortalRoleName(role.name)) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    if (role.isSystem) {
      return NextResponse.json(
        { error: "Cannot delete system roles" },
        { status: 403 },
      );
    }

    if (role._count.users > 0) {
      return NextResponse.json(
        { error: "Cannot delete role assigned to users" },
        { status: 409 },
      );
    }

    await prisma.role.delete({
      where: { id: params.id },
    });

    invalidateRoleCache();
    invalidateUserCache();

    return NextResponse.json({ message: "Role deleted successfully" });
  } catch (error) {
    logger.error("Failed to delete role:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
