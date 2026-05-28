/** Reports Page Component */
import { redirect } from "next/navigation";
import { EnhancedReportsClient } from "@/components/reports/enhanced-reports-client";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { getScopedProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { getReportsOverviewData } from "@/lib/reports-overview-data";

export const metadata = {
  title: "Reports",
};

export default async function ReportsPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!hasPermission(session.user as any, Permissions.REPORT_VIEW))
    redirect("/403");

  const scopedProvince = getScopedProvince(session.user as any);
  const {
    provinceData,
    yearData,
    beneficiaryData,
    impactSummary,
    componentAnalytics,
    beneficiaryAnalytics,
    baseline,
  } = await getReportsOverviewData(scopedProvince);

  return (
    <EnhancedReportsClient
      provinceData={provinceData}
      yearData={yearData}
      beneficiaryData={beneficiaryData}
      impactSummary={impactSummary}
      componentAnalytics={componentAnalytics}
      beneficiaryAnalytics={beneficiaryAnalytics}
      baseline={baseline}
    />
  );
}
