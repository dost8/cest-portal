/** Logbook Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LogbookClient } from "@/components/logbook/logbook-client";
import { TrackerDashboardClient } from "@/components/tracker/tracker-dashboard-client";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getLogbookPageData } from "@/lib/logbook-data";

export const metadata = {
  title: "E-Logbook",
};

const INITIAL_PAGE_SIZE = 10;

export default async function LogbookPage() {
  const session = await auth();
  if (!session) redirect("/login");

  const role = session.user.role;
  const canViewLogbook = hasPermission(
    session.user as any,
    Permissions.LOGBOOK_VIEW,
  );

  if (
    !hasAnyPermission(session.user as any, [
      Permissions.LOGBOOK_VIEW,
      Permissions.TRACKER_VIEW,
    ])
  ) {
    redirect("/403");
  }

  const initialData = canViewLogbook
    ? await getLogbookPageData({
        type: "internal",
        page: 1,
        limit: INITIAL_PAGE_SIZE,
        sortBy: "date",
        sortOrder: "desc",
        viewer: session.user as any,
      })
    : null;

  if (canViewLogbook && initialData) {
    return (
      <LogbookClient
        initialItems={initialData.items as any}
        initialPagination={initialData.pagination}
        initialStats={initialData.stats}
        role={role}
      />
    );
  }

  return <TrackerDashboardClient role={role} />;
}
