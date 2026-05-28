/** Province summary Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ProvinceSummaryClient } from "@/components/reports/province-summary-client";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { getProvinceSummaryOverview } from "@/lib/province-summary-data";

export const metadata = {
  title: "Province Summary",
};

export default async function ProvinceSummaryPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!hasPermission(session.user as any, Permissions.REPORT_VIEW))
    redirect("/403");

  const scopedProvince = getScopedProvince(session.user as any);
  const { summaryData, availableYears } =
    await getProvinceSummaryOverview(scopedProvince);

  return (
    <ProvinceSummaryClient
      summaryData={summaryData}
      availableYears={availableYears}
    />
  );
}
