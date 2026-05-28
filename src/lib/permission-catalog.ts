import type { Prisma, PrismaClient } from "@prisma/client";
import {
  Permissions,
  ROLE_PERMISSIONS,
  getPermissionDescription,
  getPermissionModule,
  type Role,
} from "@/config/permissions";

type PermissionClient = PrismaClient | Prisma.TransactionClient;

const CATALOG_SYNC_TTL_MS = 60 * 60 * 1000;
let permissionCatalogSyncedAt = 0;
let systemRolesSyncedAt = 0;
let permissionCatalogSyncPromise: Promise<void> | null = null;
let systemRolesSyncPromise: Promise<void> | null = null;

const SYSTEM_ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Full access to the portal.",
  DATA_MANAGER: "Manages project records and reports.",
  RPMO: "Reviews regional project data.",
  COORDINATOR: "Monitors assigned project data.",
  PROJECT_LEADER: "Updates assigned project details.",
};

export async function syncPermissionCatalog(prisma: PermissionClient) {
  const permissionActions = Object.values(Permissions);

  for (const action of permissionActions) {
    await prisma.permission.upsert({
      where: { action },
      update: {
        module: getPermissionModule(action),
        description: getPermissionDescription(action),
      },
      create: {
        action,
        module: getPermissionModule(action),
        description: getPermissionDescription(action),
      },
    });
  }

  await prisma.permission.deleteMany({
    where: {
      action: {
        notIn: permissionActions,
      },
    },
  });
}

export async function syncSystemRolesAndPermissions(prisma: PermissionClient) {
  await syncPermissionCatalog(prisma);

  for (const [roleName, rolePermissions] of Object.entries(
    ROLE_PERMISSIONS,
  ) as [Role, string[]][]) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {
        isSystem: true,
        description: SYSTEM_ROLE_DESCRIPTIONS[roleName],
      },
      create: {
        name: roleName,
        isSystem: true,
        description: SYSTEM_ROLE_DESCRIPTIONS[roleName],
      },
    });

    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id },
    });

    const permissionRecords = await prisma.permission.findMany({
      where: { action: { in: rolePermissions } },
    });

    if (permissionRecords.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissionRecords.map((permission) => ({
          roleId: role.id,
          permissionId: permission.id,
        })),
        skipDuplicates: true,
      });
    }

    await prisma.user.updateMany({
      where: {
        role: roleName,
        roleId: null,
      },
      data: { roleId: role.id },
    });
  }
}

export async function ensurePermissionCatalog(
  prisma: PermissionClient,
  ttlMs = CATALOG_SYNC_TTL_MS,
) {
  const now = Date.now();
  if (permissionCatalogSyncedAt && now - permissionCatalogSyncedAt < ttlMs) {
    return false;
  }

  if (!permissionCatalogSyncPromise) {
    permissionCatalogSyncPromise = syncPermissionCatalog(prisma)
      .then(() => {
        permissionCatalogSyncedAt = Date.now();
        return undefined;
      })
      .finally(() => {
        permissionCatalogSyncPromise = null;
      });
  }

  await permissionCatalogSyncPromise;
  return true;
}

export async function ensureSystemRolesAndPermissions(
  prisma: PermissionClient,
  ttlMs = CATALOG_SYNC_TTL_MS,
) {
  const now = Date.now();
  if (systemRolesSyncedAt && now - systemRolesSyncedAt < ttlMs) {
    return false;
  }

  if (!systemRolesSyncPromise) {
    systemRolesSyncPromise = syncSystemRolesAndPermissions(prisma)
      .then(() => {
        const syncedAt = Date.now();
        systemRolesSyncedAt = syncedAt;
        permissionCatalogSyncedAt = syncedAt;
        return undefined;
      })
      .finally(() => {
        systemRolesSyncPromise = null;
      });
  }

  await systemRolesSyncPromise;
  return true;
}
