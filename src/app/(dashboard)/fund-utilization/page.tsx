import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { FundUtilizationClient } from "@/components/fund-utilization/fund-utilization-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { getFundUtilizationOverviewData } from "@/lib/fund-utilization-data";

const INITIAL_PAGE_SIZE = 10;

export const metadata = {
  title: "Fund Utilization",
};

export default async function FundUtilizationPage() {
  const session = await auth();
  if (!session) redirect("/login");

  const canView = hasPermission(
    session.user as any,
    Permissions.FUND_UTIL_VIEW,
  );
  const canManage = hasPermission(
    session.user as any,
    Permissions.FUND_UTIL_MANAGE,
  );

  if (!canView) {
    redirect("/403");
  }

  const scopedProvince = getScopedProvince(session.user as any);
  const initialData = await getFundUtilizationOverviewData({
    scopedProvince,
    page: 1,
    limit: INITIAL_PAGE_SIZE,
  });

  return (
    <FundUtilizationClient
      initialItems={initialData.items}
      initialPagination={initialData.pagination}
      initialStats={initialData.stats}
      initialProvinceSummary={initialData.provinceSummary}
      canManage={canManage}
      provinces={initialData.availableProvinces}
      yearOptions={initialData.yearOptions}
      userProvince={scopedProvince ?? undefined}
    />
  );
}
