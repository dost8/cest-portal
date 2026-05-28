import { prisma } from "@/lib/prisma";
import { emailService } from "@/lib/email";
import { getAppBaseUrlAsync } from "@/lib/app-url-runtime";
import { getStorageObjectPath } from "@/lib/storage-refs";

export interface AnnouncementDeliveryResult {
  inAppStatus: string;
  emailStatus: string;
  emailRecipients: number;
}

interface DeliverAnnouncementInput {
  announcementId: string;
  title: string;
  content: string;
  channels: string[];
  attachmentUrl?: string | null;
}

function parseNotificationPreferences(raw: string | null) {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      email: parsed?.email !== false,
      inApp: parsed?.inApp !== false,
    };
  } catch {
    return {
      email: true,
      inApp: true,
    };
  }
}

export function parseAnnouncementChannels(
  raw: string | null | undefined,
): string[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item).toUpperCase())
      .filter((item) => ["IN_APP", "EMAIL"].includes(item));
  } catch {
    return [];
  }
}

export function getSupabaseStoragePath(
  publicUrl: string | null | undefined,
): string | null {
  return getStorageObjectPath(publicUrl, "chat-uploads");
}

export function getAnnouncementAttachmentPath(announcementId: string) {
  return `/announcements/${encodeURIComponent(announcementId)}/attachment`;
}

export async function getAnnouncementAttachmentUrl(announcementId: string) {
  return `${await getAppBaseUrlAsync()}${getAnnouncementAttachmentPath(announcementId)}`;
}

export async function deliverAnnouncement({
  announcementId,
  title,
  content,
  channels,
  attachmentUrl,
}: DeliverAnnouncementInput): Promise<AnnouncementDeliveryResult> {
  const announcementUrl = `${await getAppBaseUrlAsync()}/dashboard`;
  const plainTextContent = content
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  let inAppStatus = "skipped";
  let emailStatus = "skipped";
  let emailRecipients = 0;

  if (channels.includes("IN_APP")) {
    inAppStatus = "sent";
    await prisma.notificationLog.create({
      data: {
        ruleId: announcementId,
        triggerType: "ANNOUNCEMENT",
        channel: "IN_APP",
        recipient: "ALL_USERS",
        status: "sent",
        metadata: JSON.stringify({
          announcementId,
          title,
        }),
      },
    });
  }

  if (channels.includes("EMAIL")) {
    const users = await prisma.user.findMany({
      where: {
        active: true,
        deleted: false,
      },
      select: {
        email: true,
        notifications: true,
      },
    });

    const emails = users
      .filter((user) => parseNotificationPreferences(user.notifications).email)
      .map((user) => user.email)
      .filter(Boolean);

    emailRecipients = emails.length;

    if (emails.length > 0 && (await emailService.isSMTPConfigured())) {
      const result = await emailService.sendEmail({
        to: emails,
        subject: `[Announcement] ${title}`,
        text: `${title}\n\n${plainTextContent}\n\nOpen dashboard: ${announcementUrl}`,
        html: `
          <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
            <h2 style="margin-bottom:12px;">${title}</h2>
            <div>${content}</div>
            ${attachmentUrl ? `<p style="margin-top:16px;"><a href="${attachmentUrl}">Open attached memo</a></p>` : ""}
            <p style="margin-top:16px;">Open dashboard: <a href="${announcementUrl}">${announcementUrl}</a></p>
          </div>
        `,
      });

      emailStatus = result.success ? "sent" : "failed";
    } else {
      emailStatus = emails.length > 0 ? "failed" : "skipped";
    }

    await prisma.notificationLog.create({
      data: {
        ruleId: announcementId,
        triggerType: "ANNOUNCEMENT",
        channel: "EMAIL",
        recipient: `ALL_USERS (${emailRecipients} recipients)`,
        status: emailStatus,
        errorMsg:
          emailStatus === "failed"
            ? "Announcement email delivery failed or SMTP not configured"
            : null,
        metadata: JSON.stringify({
          announcementId,
          title,
          recipientCount: emailRecipients,
        }),
      },
    });
  }

  return {
    inAppStatus,
    emailStatus,
    emailRecipients,
  };
}
