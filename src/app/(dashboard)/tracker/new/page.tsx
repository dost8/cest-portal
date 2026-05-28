/** New Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { TrackerNewClient } from "@/components/tracker/tracker-new-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export const metadata = {
  title: "New Tracker Entry",
};

export default async function TrackerNewPage() {
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    redirect("/403");
  }

  return <TrackerNewClient />;
}
