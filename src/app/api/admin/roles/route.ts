import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { getRolePageData, getRoleStatsData } from "@/lib/role-data";
import { invalidateRoleCache, invalidateUserCache } from "@/lib/db-cache";
import {
  ensureSystemRolesAndPermissions,
  syncPermissionCatalog,
} from "@/lib/permission-catalog";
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

export async function GET(req: NextRequest) {
  const session = await auth();

  // Dynamic Permission Check
  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const syncedCatalog = await ensureSystemRolesAndPermissions(prisma);
    if (syncedCatalog) invalidateRoleCache();

    const { searchParams } = new URL(req.url);
    const [pageData, stats] = await Promise.all([
      getRolePageData({
        page: Math.max(1, parseInt(searchParams.get("page") || "1")),
        pageSize: Math.min(
          100,
          Math.max(10, parseInt(searchParams.get("pageSize") || "10")),
        ),
        search: searchParams.get("search"),
        type: searchParams.get("type"),
        sortField: searchParams.get("sort") || "name",
        sortOrder: searchParams.get("order") === "desc" ? "desc" : "asc",
      }),
      getRoleStatsData(),
    ]);

    return NextResponse.json({
      ...pageData,
      stats,
    });
  } catch (error) {
    logger.error("Failed to fetch roles:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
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
    const name = normalizeRoleName(body.name);
    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : body.description;
    const permissions = parsePermissionActions(body.permissions);

    if (!name) {
      return NextResponse.json(
        { error: "Role name is required" },
        { status: 400 },
      );
    }

    if (isDisabledPortalRoleName(name)) {
      return NextResponse.json(
        {
          error:
            "Project Leader is a project contact only and cannot access the portal",
        },
        { status: 400 },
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

    const existingRole = await prisma.role.findUnique({
      where: { name },
    });

    if (existingRole) {
      return NextResponse.json(
        { error: "Role already exists" },
        { status: 409 },
      );
    }

    // Start a transaction to create role and assign permissions
    const newRole = await prisma.$transaction(async (tx) => {
      await syncPermissionCatalog(tx);

      const role = await tx.role.create({
        data: {
          name,
          description,
        },
      });

      const permissionRecords = await tx.permission.findMany({
        where: { action: { in: permissions } },
      });

      const rolePermissionsData = permissionRecords.map((p) => ({
        roleId: role.id,
        permissionId: p.id,
      }));

      if (rolePermissionsData.length > 0) {
        await tx.rolePermission.createMany({
          data: rolePermissionsData,
        });
      }

      return role;
    });

    invalidateRoleCache();
    invalidateUserCache();

    return NextResponse.json(newRole, { status: 201 });
  } catch (error) {
    logger.error("Failed to create role:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
