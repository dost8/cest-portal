import { Metadata } from "next";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { redirect } from "next/navigation";
import { RoleListClient } from "@/components/admin/role-list-client";
import { getRolePageData, getRoleStatsData } from "@/lib/role-data";
import { prisma } from "@/lib/prisma";
import { invalidateRoleCache } from "@/lib/db-cache";
import { ensureSystemRolesAndPermissions } from "@/lib/permission-catalog";

export const metadata: Metadata = {
  title: "Role Management",
  description: "Manage system roles and permissions",
};

async function getRolesPageData() {
  const session = await auth();
  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    return null;
  }

  const syncedCatalog = await ensureSystemRolesAndPermissions(prisma);
  if (syncedCatalog) invalidateRoleCache();

  const [pageData, stats] = await Promise.all([
    getRolePageData({
      page: 1,
      pageSize: 10,
      sortField: "name",
      sortOrder: "asc",
    }),
    getRoleStatsData(),
  ]);

  return { pageData, stats };
}

export default async function RolesPage() {
  const roleData = await getRolesPageData();

  if (!roleData) {
    redirect("/dashboard");
    return null;
  }

  return (
    <RoleListClient
      initialRoles={roleData.pageData.roles}
      initialPagination={{
        total: roleData.pageData.total,
        page: roleData.pageData.page,
        pageSize: roleData.pageData.pageSize,
        totalPages: roleData.pageData.totalPages,
      }}
      initialStats={roleData.stats}
    />
  );
}
