/** New Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ProjectForm } from "@/components/projects/project-form";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export const metadata = {
  title: "Create Project",
};

export default async function NewProjectPage() {
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.PROJECT_CREATE)) {
    redirect("/403");
  }

  return <ProjectForm mode="create" />;
}
