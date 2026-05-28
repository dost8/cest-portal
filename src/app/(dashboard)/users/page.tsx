/** Users Page Component */
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { EnhancedUsersClient } from "@/components/users/enhanced-users-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getUserPageData, getUserStatsData } from "@/lib/user-data";

export const metadata = {
  title: "User Management",
};

export default async function UsersPage(props: {
  searchParams: Promise<{ page?: string; pageSize?: string }>;
}) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.USER_VIEW)) {
    redirect("/403");
  }

  const page = parseInt(searchParams?.page || "1");
  const pageSize = Math.min(
    100,
    Math.max(10, parseInt(searchParams.pageSize || "10")),
  );

  const [pageData, stats, roles] = await Promise.all([
    getUserPageData({
      page,
      pageSize,
      sortField: "role",
      sortOrder: "asc",
    }),
    getUserStatsData(),
    prisma.role.findMany({
      where: {
        name: { not: "PROJECT_LEADER" },
      },
      select: {
        id: true,
        name: true,
        isSystem: true,
        description: true,
      },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    }),
  ]);

  return (
    <EnhancedUsersClient
      initialUsers={pageData.users}
      availableRoles={roles}
      initialPagination={{
        total: pageData.total,
        page: pageData.page,
        pageSize: pageData.pageSize,
        totalPages: pageData.totalPages,
      }}
      initialStats={stats}
    />
  );
}
