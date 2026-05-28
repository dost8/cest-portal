import { MaintenanceScreen } from "@/components/maintenance-screen";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { isMaintenanceModeEnabled } from "@/lib/system-settings";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Maintenance",
};

export default async function MaintenancePage() {
  const maintenanceModeEnabled = await isMaintenanceModeEnabled();
  if (!maintenanceModeEnabled) {
    redirect("/login");
  }

  const session = await auth();
  if (
    session &&
    hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
  ) {
    redirect("/settings");
  }

  return <MaintenanceScreen />;
}
