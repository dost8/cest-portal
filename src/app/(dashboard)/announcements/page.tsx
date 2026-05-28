import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { AnnouncementListClient } from "@/components/announcements/announcement-list-client";
import { getAnnouncementDeliveryConfigStatus } from "@/lib/announcement-delivery-config";
import {
  getAnnouncementPageData,
  type AnnouncementPageData,
} from "@/lib/announcement-data";

const ANNOUNCEMENT_SORT_FIELDS = new Set([
  "title",
  "status",
  "createdByName",
  "createdAt",
]);

function isMissingAnnouncementTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeError = error as { code?: string; message?: string };
  return (
    maybeError.code === "P2021" ||
    Boolean(
      maybeError.message?.includes(
        "The table `public.Announcement` does not exist",
      ),
    )
  );
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Announcements",
};

interface SearchParams {
  page?: string;
  pageSize?: string;
  search?: string;
  status?: string;
  channel?: string;
  sort?: string;
  order?: string;
}

export default async function AnnouncementsPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    redirect("/403");
  }

  const page = Math.max(1, parseInt(searchParams.page || "1"));
  const pageSize = Math.min(
    100,
    Math.max(1, parseInt(searchParams.pageSize || "10")),
  );
  const sortField = ANNOUNCEMENT_SORT_FIELDS.has(searchParams.sort || "")
    ? (searchParams.sort as string)
    : "createdAt";
  const sortOrder = searchParams.order === "asc" ? "asc" : "desc";
  const deliveryConfigPromise = hasPermission(
    session.user as any,
    Permissions.SETTINGS_MANAGE,
  )
    ? getAnnouncementDeliveryConfigStatus()
    : Promise.resolve(null);

  let tableReady = true;
  let pageData: AnnouncementPageData = {
    announcements: [],
    totalCount: 0,
    publishedCount: 0,
    draftCount: 0,
    archivedCount: 0,
    onDashboardCount: 0,
    totalPages: 1,
    currentPage: page,
    pageSize,
  };
  let deliveryConfig: Awaited<
    ReturnType<typeof getAnnouncementDeliveryConfigStatus>
  > | null = null;

  try {
    [pageData, deliveryConfig] = await Promise.all([
      getAnnouncementPageData({
        page,
        pageSize,
        search: searchParams.search || null,
        status: searchParams.status || null,
        channel: searchParams.channel || null,
        sortField,
        sortOrder,
      }),
      deliveryConfigPromise,
    ]);
  } catch (error) {
    if (!isMissingAnnouncementTable(error)) {
      throw error;
    }
    tableReady = false;
  }

  return (
    <AnnouncementListClient
      announcements={pageData.announcements}
      totalCount={pageData.totalCount}
      publishedCount={pageData.publishedCount}
      draftCount={pageData.draftCount}
      archivedCount={pageData.archivedCount}
      onDashboardCount={pageData.onDashboardCount}
      totalPages={pageData.totalPages}
      currentPage={pageData.currentPage}
      pageSize={pageData.pageSize}
      searchParams={searchParams as Record<string, string | undefined>}
      canManage={hasPermission(
        session.user as any,
        Permissions.SETTINGS_MANAGE,
      )}
      tableReady={tableReady}
      deliveryConfig={deliveryConfig}
    />
  );
}
