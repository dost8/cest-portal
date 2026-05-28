/** [id] Page Component */
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { UserProfileClient } from "@/components/users/user-profile-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export const metadata = {
  title: "User Profile",
};

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.USER_VIEW))
    redirect("/403");

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      province: true,
      mobile: true,
      active: true,
      lastLogin: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
      savedViews: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          description: true,
          filters: true,
          isDefault: true,
          createdAt: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/users");
  }

  const serialized = {
    ...user,
    lastLogin: user.lastLogin?.toISOString() || null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    deletedAt: user.deletedAt?.toISOString() || null,
    auditLogs: [],
    savedViews: user.savedViews.map((view: any) => ({
      ...view,
      createdAt: view.createdAt.toISOString(),
    })),
  };

  return <UserProfileClient user={serialized} />;
}
