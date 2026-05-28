import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

import { hasPermission } from "@/lib/rbac";
import {
  Permissions,
  getPermissionLabel,
  getPermissionModuleOrder,
} from "@/config/permissions";
import { logger } from "@/lib/logger";
import { ensurePermissionCatalog } from "@/lib/permission-catalog";
import { invalidateRoleCache } from "@/lib/db-cache";

export async function GET(_req: NextRequest) {
  const session = await auth();

  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const syncedCatalog = await ensurePermissionCatalog(prisma);
    if (syncedCatalog) invalidateRoleCache();

    const permissions = await prisma.permission.findMany();
    const sortedPermissions = permissions.sort((a, b) => {
      const moduleOrder =
        getPermissionModuleOrder(a.module) - getPermissionModuleOrder(b.module);
      if (moduleOrder !== 0) return moduleOrder;
      return getPermissionLabel(a.action).localeCompare(
        getPermissionLabel(b.action),
      );
    });

    // Group by module for easier frontend consumption
    const groupedPermissions = sortedPermissions.reduce(
      (acc, perm) => {
        if (!acc[perm.module]) {
          acc[perm.module] = [];
        }
        acc[perm.module].push({
          ...perm,
          label: getPermissionLabel(perm.action),
        });
        return acc;
      },
      {} as Record<
        string,
        Array<(typeof sortedPermissions)[number] & { label: string }>
      >,
    );

    return NextResponse.json(groupedPermissions);
  } catch (error) {
    logger.error("Failed to fetch permissions:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
