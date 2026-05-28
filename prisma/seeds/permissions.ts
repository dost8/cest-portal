import { PrismaClient } from "@prisma/client";
import { ROLE_PERMISSIONS } from "../../src/config/permissions";
import { syncSystemRolesAndPermissions } from "../../src/lib/permission-catalog";

export async function seedPermissions(prisma: PrismaClient) {
  console.log("Seeding permissions and roles...");

  await syncSystemRolesAndPermissions(prisma);

  for (const roleName of Object.keys(ROLE_PERMISSIONS)) {
    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) continue;

    const permissionCount = await prisma.rolePermission.count({
      where: { roleId: role.id },
    });
    console.log(
      `Role '${roleName}' synced with ${permissionCount} permissions.`,
    );
  }
}
