import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import { FundUtilizationDetail } from "@/components/fund-utilization/fund-utilization-detail";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";

interface Props {
  params: Promise<{ id: string }>;
}

export const metadata = {
  title: "Fund Utilization Details",
};

export default async function FundUtilizationDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  const role = session.user.role;
  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_VIEW)) {
    redirect("/403");
  }

  // Fetch fund utilization with all related data
  const item = await prisma.fundUtilization.findUnique({
    where: { id },
    include: {
      components: {
        orderBy: { sortOrder: "asc" },
        include: {
          expenditures: {
            orderBy: { sortOrder: "asc" },
          },
        },
      },
      expenditures: {
        orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
      },
    },
  });

  if (!item) notFound();

  if (!canAccessProvince(session.user as any, item.province)) {
    redirect("/403");
  }

  const canManage = hasPermission(
    session.user as any,
    Permissions.FUND_UTIL_MANAGE,
  );

  // Serialize dates
  const serialized = JSON.parse(JSON.stringify(item));

  return (
    <FundUtilizationDetail
      item={serialized}
      role={role}
      canManage={canManage}
    />
  );
}
