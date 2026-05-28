import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  deliverAnnouncement,
  getAnnouncementAttachmentUrl,
  parseAnnouncementChannels,
} from "@/lib/announcement-delivery";
import { deleteStoredFile } from "@/lib/supabase";
import { invalidateAnnouncementCache } from "@/lib/db-cache";

function revalidateAnnouncementViews() {
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids)
      ? body.ids.map((id: unknown) => String(id)).filter(Boolean)
      : [];
    const status = String(body.status || "").toUpperCase();

    if (ids.length === 0) {
      return NextResponse.json(
        { message: "No announcement IDs provided" },
        { status: 400 },
      );
    }

    if (!["PUBLISHED", "ARCHIVED", "DRAFT"].includes(status)) {
      return NextResponse.json(
        { message: "Invalid bulk status" },
        { status: 400 },
      );
    }

    const existingAnnouncements = await prisma.announcement.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        content: true,
        channels: true,
        status: true,
        attachmentUrl: true,
      },
    });

    const result = await prisma.announcement.updateMany({
      where: { id: { in: ids } },
      data: { status },
    });

    if (status === "PUBLISHED") {
      for (const announcement of existingAnnouncements.filter(
        (item) => item.status !== "PUBLISHED",
      )) {
        const channels = parseAnnouncementChannels(announcement.channels);
        await deliverAnnouncement({
          announcementId: announcement.id,
          title: announcement.title,
          content: announcement.content,
          channels,
          attachmentUrl: announcement.attachmentUrl
            ? await getAnnouncementAttachmentUrl(announcement.id)
            : null,
        });
      }
    }

    invalidateAnnouncementCache();
    revalidateAnnouncementViews();

    return NextResponse.json({ success: true, count: result.count });
  } catch (error: any) {
    return NextResponse.json(
      { message: error.message || "Bulk update failed" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids)
      ? body.ids.map((id: unknown) => String(id)).filter(Boolean)
      : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { message: "No announcement IDs provided" },
        { status: 400 },
      );
    }

    const announcements = await prisma.announcement.findMany({
      where: { id: { in: ids } },
      select: {
        attachmentUrl: true,
      },
    });

    const result = await prisma.announcement.deleteMany({
      where: { id: { in: ids } },
    });

    for (const announcement of announcements) {
      await deleteStoredFile(announcement.attachmentUrl);
    }

    invalidateAnnouncementCache();
    revalidateAnnouncementViews();

    return NextResponse.json({ success: true, count: result.count });
  } catch (error: any) {
    return NextResponse.json(
      { message: error.message || "Bulk delete failed" },
      { status: 500 },
    );
  }
}
