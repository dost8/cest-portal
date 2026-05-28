import { DOSTFormsClient } from "@/components/dost-forms/dost-forms-client";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { DOSTFormFile, listDOSTForms } from "@/lib/dost-forms-storage";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { redirect } from "next/navigation";

export const metadata = {
  title: "DOST Forms",
  description: "Download DOST forms",
};

export const dynamic = "force-dynamic";

export default async function DOSTFormsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    redirect("/403");
  }

  let files: DOSTFormFile[] = [];

  try {
    files = await listDOSTForms();
  } catch (error) {
    logger.error("Error reading DOST forms from Supabase:", error);
  }

  return (
    <DOSTFormsClient
      files={files}
      canManage={hasPermission(
        session.user as any,
        Permissions.DOST_FORMS_MANAGE,
      )}
    />
  );
}
