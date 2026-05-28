import { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RoleForm } from "@/components/admin/role-form";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { ensureSystemRolesAndPermissions } from "@/lib/permission-catalog";

interface EditRolePageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    mode?: string;
  }>;
}

export async function generateMetadata({
  params,
}: EditRolePageProps): Promise<Metadata> {
  const { id } = await params;
  const role = await prisma.role.findUnique({
    where: { id },
  });

  if (!role) {
    return {
      title: "Role Not Found",
    };
  }

  return {
    title: `Role: ${role.name}`,
  };
}

export default async function EditRolePage({
  params,
  searchParams,
}: EditRolePageProps) {
  const { id } = await params;
  const { mode } = await searchParams;
  const session = await auth();
  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    redirect("/dashboard");
    return null;
  }

  await ensureSystemRolesAndPermissions(prisma);

  const role = await prisma.role.findUnique({
    where: { id },
    include: {
      permissions: {
        include: {
          permission: true,
        },
      },
    },
  });

  if (!role) {
    notFound();
  }

  const initialData = {
    id: role.id,
    name: role.name,
    description: role.description || undefined,
    permissions: role.permissions.map((p) => p.permission.action),
    isSystem: role.isSystem,
  };

  return (
    <RoleForm
      initialData={initialData}
      mode={role.isSystem || mode === "view" ? "view" : "edit"}
    />
  );
}
