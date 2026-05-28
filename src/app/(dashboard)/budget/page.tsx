/** Budget Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { BudgetAllocationClient } from "@/components/budget/budget-allocation-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { getBudgetOverviewData } from "@/lib/budget-data";

const INITIAL_PAGE_SIZE = 10;

export const metadata = {
  title: "Budget Allocation",
};

export default async function BudgetAllocationPage() {
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.BUDGET_VIEW)) {
    redirect("/403");
  }

  const scopedProvince = getScopedProvince(session.user as any);
  const initialData = await getBudgetOverviewData({
    scopedProvince,
    page: 1,
    limit: INITIAL_PAGE_SIZE,
  });

  return (
    <BudgetAllocationClient
      initialItems={initialData.items}
      initialPagination={initialData.pagination}
      initialStats={initialData.stats}
      availableYears={initialData.availableYears}
      scopedProvince={scopedProvince ?? null}
    />
  );
}
