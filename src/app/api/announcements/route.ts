import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { sanitizeHtml, sanitizeString } from "@/lib/sanitize";
import { deleteStoredFile, uploadPrivateFile } from "@/lib/supabase";
import {
  deliverAnnouncement,
  getAnnouncementAttachmentPath,
  getAnnouncementAttachmentUrl,
} from "@/lib/announcement-delivery";
import { logger } from "@/lib/logger";
import { invalidateAnnouncementCache } from "@/lib/db-cache";
import { getAnnouncementDeliveryByAnnouncement } from "@/lib/announcement-data";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "text/plain",
]);
const ALLOWED_EXTENSIONS = [
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "pdf",
  "png",
  "txt",
] as const;

async function uploadAnnouncementAttachment(file: File, userId: string) {
  const upload = await validateUploadFile(file, {
    allowedExtensions: ALLOWED_EXTENSIONS,
    allowedMimeTypes: Array.from(ALLOWED_MIME_TYPES),
    maxBytes: MAX_FILE_SIZE,
    label: "memo file",
  });
  const fileName = createStorageFileName("memo", upload.extension);
  const filePath = `announcements/${userId}/${fileName}`;
  const storageRef = await uploadPrivateFile(
    "chat-uploads",
    filePath,
    upload.buffer,
    upload.contentType,
  );

  return {
    attachmentName: upload.safeOriginalName,
    attachmentUrl: storageRef,
  };
}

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

function parseChannels(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || !raw) return ["IN_APP"];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ["IN_APP"];
    return Array.from(
      new Set(
        parsed
          .map((item) => String(item).toUpperCase())
          .filter((item) => ["IN_APP", "EMAIL"].includes(item)),
      ),
    );
  } catch {
    return ["IN_APP"];
  }
}

function sanitizeStatus(raw: unknown): "DRAFT" | "PUBLISHED" | "ARCHIVED" {
  const value = String(raw || "").toUpperCase();
  if (value === "DRAFT" || value === "ARCHIVED") return value;
  return "PUBLISHED";
}

function toAnnouncementResponse<
  T extends { id: string; attachmentUrl: string | null },
>(announcement: T) {
  return {
    ...announcement,
    attachmentUrl: announcement.attachmentUrl
      ? getAnnouncementAttachmentPath(announcement.id)
      : null,
  };
}

function revalidateAnnouncementViews() {
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
}

export async function GET() {
  let announcements;
  try {
    announcements = await prisma.announcement.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        content: true,
        attachmentName: true,
        attachmentUrl: true,
        channels: true,
        createdByName: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (isMissingAnnouncementTable(error)) {
      return NextResponse.json({ announcements: [] });
    }
    throw error;
  }

  return NextResponse.json({
    announcements: announcements.map((announcement) => ({
      ...toAnnouncementResponse(announcement),
      channels: (() => {
        try {
          const parsed = JSON.parse(announcement.channels || "[]");
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })(),
      createdAt: announcement.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const title = sanitizeString(
      String(formData.get("title") || ""),
      160,
    ).trim();
    const content = sanitizeHtml(String(formData.get("content") || ""));
    const channels = parseChannels(formData.get("channels"));
    const status = sanitizeStatus(formData.get("status"));
    const file = formData.get("attachment");

    if (!title || !content) {
      return NextResponse.json(
        { message: "Title and content are required" },
        { status: 400 },
      );
    }

    let attachmentName: string | null = null;
    let attachmentUrl: string | null = null;

    if (file instanceof File && file.size > 0) {
      const uploadedAttachment = await uploadAnnouncementAttachment(
        file,
        session.user.id,
      );
      attachmentName = uploadedAttachment.attachmentName;
      attachmentUrl = uploadedAttachment.attachmentUrl;
    }

    const announcement = await prisma.announcement.create({
      data: {
        title,
        content,
        attachmentName,
        attachmentUrl,
        channels: JSON.stringify(channels),
        status,
        createdById: session.user.id,
        createdByName: session.user.name || session.user.email || "System",
      },
    });

    const delivery =
      status === "PUBLISHED"
        ? await deliverAnnouncement({
            announcementId: announcement.id,
            title,
            content,
            channels,
            attachmentUrl: attachmentUrl
              ? await getAnnouncementAttachmentUrl(announcement.id)
              : null,
          })
        : {
            inAppStatus: "skipped",
            emailStatus: "skipped",
            emailRecipients: 0,
          };
    const deliveryLogs = [
      ...(channels.includes("IN_APP")
        ? [{ channel: "IN_APP", status: delivery.inAppStatus }]
        : []),
      ...(channels.includes("EMAIL")
        ? [{ channel: "EMAIL", status: delivery.emailStatus }]
        : []),
    ];

    invalidateAnnouncementCache();
    revalidateAnnouncementViews();

    return NextResponse.json({
      announcement: {
        ...toAnnouncementResponse(announcement),
        channels,
        delivery: deliveryLogs,
        status: announcement.status,
        createdAt: announcement.createdAt.toISOString(),
      },
      delivery,
    });
  } catch (error: any) {
    if (isMissingAnnouncementTable(error)) {
      return NextResponse.json(
        {
          message:
            "Announcements table is not ready yet. Run the database migration/setup first.",
        },
        { status: 503 },
      );
    }
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }
    logger.error("Announcement creation failed:", error);
    return NextResponse.json(
      { message: error.message || "Failed to create announcement" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let id = "";
    let title = "";
    let content = "";
    let status: "DRAFT" | "PUBLISHED" | "ARCHIVED" = "PUBLISHED";
    let channels: string[] = ["IN_APP"];
    let removeAttachment = false;
    let file: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      id = String(formData.get("id") || "");
      title = sanitizeString(String(formData.get("title") || ""), 160).trim();
      content = sanitizeHtml(String(formData.get("content") || ""));
      status = sanitizeStatus(formData.get("status"));
      channels = parseChannels(formData.get("channels"));
      removeAttachment =
        String(formData.get("removeAttachment") || "") === "true";
      const maybeFile = formData.get("attachment");
      file = maybeFile instanceof File ? maybeFile : null;
    } else {
      const body = await req.json();
      id = String(body.id || "");
      title = sanitizeString(String(body.title || ""), 160).trim();
      content = sanitizeHtml(String(body.content || ""));
      status = sanitizeStatus(body.status);
      channels = Array.isArray(body.channels)
        ? Array.from(
            new Set(
              body.channels
                .map((item: unknown) => String(item).toUpperCase())
                .filter((item: string) => ["IN_APP", "EMAIL"].includes(item)),
            ),
          )
        : ["IN_APP"];
      removeAttachment = body.removeAttachment === true;
    }

    if (!id || !title || !content) {
      return NextResponse.json(
        { message: "id, title, and content are required" },
        { status: 400 },
      );
    }

    const existingAnnouncement = await prisma.announcement.findUnique({
      where: { id },
      select: {
        status: true,
        attachmentName: true,
        attachmentUrl: true,
      },
    });

    if (!existingAnnouncement) {
      return NextResponse.json(
        { message: "Announcement not found" },
        { status: 404 },
      );
    }

    let attachmentName = existingAnnouncement.attachmentName;
    let attachmentUrl = existingAnnouncement.attachmentUrl;

    if (removeAttachment && attachmentUrl) {
      await deleteStoredFile(attachmentUrl);
      attachmentName = null;
      attachmentUrl = null;
    }

    if (file instanceof File && file.size > 0) {
      if (attachmentUrl) {
        await deleteStoredFile(attachmentUrl);
      }

      const uploadedAttachment = await uploadAnnouncementAttachment(
        file,
        session.user.id,
      );
      attachmentName = uploadedAttachment.attachmentName;
      attachmentUrl = uploadedAttachment.attachmentUrl;
    }

    const announcement = await prisma.announcement.update({
      where: { id },
      data: {
        title,
        content,
        status,
        channels: JSON.stringify(channels),
        attachmentName,
        attachmentUrl,
      },
      select: {
        id: true,
        title: true,
        content: true,
        attachmentName: true,
        attachmentUrl: true,
        channels: true,
        status: true,
        createdByName: true,
        createdAt: true,
      },
    });

    if (status === "PUBLISHED" && existingAnnouncement.status !== "PUBLISHED") {
      await deliverAnnouncement({
        announcementId: announcement.id,
        title,
        content,
        channels,
        attachmentUrl: attachmentUrl
          ? await getAnnouncementAttachmentUrl(announcement.id)
          : null,
      });
    }

    const delivery =
      status === "PUBLISHED"
        ? (await getAnnouncementDeliveryByAnnouncement([id])).get(id) || []
        : [];

    invalidateAnnouncementCache();
    revalidateAnnouncementViews();

    return NextResponse.json({
      announcement: {
        ...toAnnouncementResponse(announcement),
        channels,
        delivery,
        createdAt: announcement.createdAt.toISOString(),
      },
    });
  } catch (error: any) {
    if (isMissingAnnouncementTable(error)) {
      return NextResponse.json(
        {
          message:
            "Announcements table is not ready yet. Run the database migration/setup first.",
        },
        { status: 503 },
      );
    }
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { message: error.message || "Failed to update announcement" },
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
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { message: "Announcement id is required" },
        { status: 400 },
      );
    }

    const existingAnnouncement = await prisma.announcement.findUnique({
      where: { id },
      select: {
        attachmentUrl: true,
      },
    });

    await prisma.announcement.delete({ where: { id } });

    await deleteStoredFile(existingAnnouncement?.attachmentUrl);

    invalidateAnnouncementCache();
    revalidateAnnouncementViews();

    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (isMissingAnnouncementTable(error)) {
      return NextResponse.json(
        {
          message:
            "Announcements table is not ready yet. Run the database migration/setup first.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { message: error.message || "Failed to delete announcement" },
      { status: 500 },
    );
  }
}
