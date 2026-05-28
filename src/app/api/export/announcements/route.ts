import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import {
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import { getAnnouncementExportData } from "@/lib/announcement-data";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.REPORT_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const channel = searchParams.get("channel") || "";

  const announcements = await getAnnouncementExportData({
    search,
    status,
    channel,
  });

  const headers = [
    "Title",
    "Status",
    "Channels",
    "Delivery",
    "Posted By",
    "Created At",
    "Attachment",
    "Content",
  ];

  const rows = announcements.map((announcement) => [
    csvCell(announcement.title),
    csvCell(announcement.status),
    csvCell(announcement.channels.join("; ")),
    csvCell(
      announcement.delivery
        .map((item) => `${item.channel}:${item.status}`)
        .join("; "),
    ),
    csvCell(announcement.createdByName),
    csvCell(announcement.createdAt),
    csvCell(announcement.attachmentName || ""),
    csvCell(
      announcement.content
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ),
  ]);

  const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join(
    "\n",
  );
  const timestamp = new Date().toISOString().split("T")[0];
  await logDataExport(req, session.user as any, "announcements-csv", {
    rowCount: announcements.length,
    status: status || null,
    channel: channel || null,
  });

  return new NextResponse(csv, {
    headers: exportHeaders("text/csv", `announcements-${timestamp}.csv`),
  });
}
