import { Metadata } from "next";
import { RoleForm } from "@/components/admin/role-form";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Create Role",
  description: "Create a new role with specific permissions",
};

export default async function CreateRolePage() {
  const session = await auth();
  if (
    !session ||
    !session.user ||
    !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    redirect("/dashboard");
    return null;
  }

  return <RoleForm mode="create" />;
}
