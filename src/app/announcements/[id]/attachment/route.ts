import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  buildAttachmentContentDisposition,
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = await props.params;
  const canViewAnnouncements = hasPermission(
    session.user as any,
    Permissions.PROJECT_VIEW,
  );
  const canManageAnnouncements = hasPermission(
    session.user as any,
    Permissions.SETTINGS_MANAGE,
  );
  if (!canViewAnnouncements && !canManageAnnouncements) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const announcement = await prisma.announcement.findUnique({
    where: { id: params.id },
    select: {
      status: true,
      attachmentName: true,
      attachmentUrl: true,
    },
  });

  if (
    !announcement?.attachmentUrl ||
    (announcement.status !== "PUBLISHED" && !canManageAnnouncements)
  ) {
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }

  const storageRef = parseStorageObjectRef(announcement.attachmentUrl);
  if (
    !storageRef ||
    storageRef.bucket !== "chat-uploads" ||
    !storageRef.filePath.startsWith("announcements/")
  ) {
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }

  try {
    const storedFile = await downloadStoredObject(announcement.attachmentUrl);
    const fileName =
      announcement.attachmentName || path.basename(storageRef.filePath);
    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Downloaded announcement attachment",
      resource: "Announcement",
      resourceId: params.id,
      metadata: {
        fileName,
      },
      ipAddress,
      userAgent,
    });

    return new NextResponse(storedFile.buffer, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": storedFile.contentType,
        "Content-Disposition": buildAttachmentContentDisposition(fileName),
        "Content-Length": storedFile.buffer.length.toString(),
      },
    });
  } catch (error) {
    logger.error("Announcement attachment download error:", error);
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }
}
