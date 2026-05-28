/**
 * Main Dashboard Page
 *
 * Server Component that:
 * - Enforces authentication
 * - Triggers background status updates (auto-status)
 * - Fetches role-specific KPI data (Admin vs. Provincial views)
 * - Renders the interactive DashboardClient
 */
import { Suspense } from "react";
import type { Session } from "next-auth";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-loading";
import { getDashboardData } from "@/lib/dashboard-service";
import { getAnnouncementDeliveryConfigStatus } from "@/lib/announcement-delivery-config";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getRequiredSession } from "@/lib/required-session";
import { provinces } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dashboard",
};

function parseDashboardDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseDashboardYear(value?: string) {
  if (!value) return undefined;
  const year = Number.parseInt(value, 10);
  return Number.isFinite(year) ? year : undefined;
}

function parseDashboardProvince(value?: string) {
  return value && (provinces as readonly string[]).includes(value)
    ? value
    : undefined;
}

export default async function DashboardPage(props: {
  searchParams?: Promise<{
    startDate?: string;
    endDate?: string;
    province?: string;
    year?: string;
    search?: string;
  }>;
}) {
  const session = await getRequiredSession();

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardPageContent
        session={session}
        searchParamsPromise={props.searchParams}
      />
    </Suspense>
  );
}

async function DashboardPageContent({
  session,
  searchParamsPromise,
}: {
  session: Session;
  searchParamsPromise?: Promise<{
    startDate?: string;
    endDate?: string;
    province?: string;
    year?: string;
    search?: string;
  }>;
}) {
  const searchParams = await searchParamsPromise;
  const role = session.user.role;
  const province = session.user.province;
  const email = session.user.email;

  const filters = {
    startDate: parseDashboardDate(searchParams?.startDate),
    endDate: parseDashboardDate(searchParams?.endDate),
    province: parseDashboardProvince(searchParams?.province),
    year: parseDashboardYear(searchParams?.year),
    search: searchParams?.search?.trim() || undefined,
  };

  const dashboardDataPromise = getDashboardData(role, province, email, filters);
  const announcementDeliveryConfigPromise = hasPermission(
    session.user as any,
    Permissions.SETTINGS_MANAGE,
  )
    ? getAnnouncementDeliveryConfigStatus()
    : Promise.resolve(null);
  const [dashboardData, announcementDeliveryConfig] = await Promise.all([
    dashboardDataPromise,
    announcementDeliveryConfigPromise,
  ]);

  return (
    <DashboardClient
      {...dashboardData}
      role={role}
      announcementDeliveryConfig={announcementDeliveryConfig}
    />
  );
}
