import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { csvCell, exportHeaders, logDataExport } from "@/lib/export-security";
import { getNotificationLogExportData } from "@/lib/notification-log-data";

const MAX_NOTIFICATION_EXPORT_ROWS = 10000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const province = searchParams.get("province");
  const type = searchParams.get("type");
  const channel = searchParams.get("channel");
  const status = searchParams.get("status");
  const notifications = await getNotificationLogExportData({
    viewer: {
      id: session.user.id,
      role: session.user.role,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    search: searchParams.get("search") || undefined,
    province: province && province !== "all" ? province : undefined,
    type: type && type !== "all" ? type : undefined,
    channel: channel && channel !== "all" ? channel : undefined,
    status: status && status !== "all" ? status : undefined,
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
    sortField: searchParams.get("sortField") || undefined,
    sortOrder: searchParams.get("sortOrder") === "asc" ? "asc" : "desc",
    maxRows: MAX_NOTIFICATION_EXPORT_ROWS,
  });

  if (notifications.length > MAX_NOTIFICATION_EXPORT_ROWS) {
    return NextResponse.json(
      {
        message: `Export is too large. Please narrow the date range or filters to ${MAX_NOTIFICATION_EXPORT_ROWS.toLocaleString()} rows or fewer.`,
      },
      { status: 413 },
    );
  }

  const headers = [
    "Date/Time Sent",
    "CEST Code",
    "Project Title",
    "Province",
    "Trigger Type",
    "Channel",
    "Recipient",
    "Status",
    "Error Message",
    "Retry Count",
    "Retried At",
  ];

  const rows = notifications.map((notification) => [
    csvCell(notification.sentAt),
    csvCell(notification.project?.cestCode || ""),
    csvCell(notification.project?.title || ""),
    csvCell(notification.project?.province || ""),
    csvCell(notification.triggerType),
    csvCell(notification.channel),
    csvCell(notification.recipient),
    csvCell(notification.status),
    csvCell(notification.errorMsg || ""),
    csvCell(notification.retryCount),
    csvCell(notification.retriedAt || ""),
  ]);

  const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join(
    "\n",
  );
  const timestamp = new Date().toISOString().split("T")[0];
  await logDataExport(req, session.user as any, "notifications-csv", {
    rowCount: notifications.length,
    province: province && province !== "all" ? province : null,
    type: type && type !== "all" ? type : null,
    channel: channel && channel !== "all" ? channel : null,
    status: status && status !== "all" ? status : null,
  });

  return new NextResponse(csv, {
    headers: exportHeaders("text/csv", `notification-log-${timestamp}.csv`),
  });
}
