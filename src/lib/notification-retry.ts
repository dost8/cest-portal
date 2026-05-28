import { emailService } from "@/lib/email";
import { prisma } from "@/lib/prisma";

export type NotificationRetryResult =
  | {
      ok: true;
      notification: {
        id: string;
        status: string;
        retryCount: number;
        retriedAt: Date | null;
        errorMsg: string | null;
      };
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

function extractEmailRecipient(recipient: string) {
  return recipient
    .split(",")
    .map((part) => part.trim())
    .find((part) => part !== "IN_APP" && part.includes("@"));
}

export async function retryNotificationDelivery(
  id: string,
): Promise<NotificationRetryResult> {
  const notification = await prisma.notificationLog.findUnique({
    where: { id },
    include: {
      project: { select: { cestCode: true, title: true } },
    },
  });

  if (!notification) {
    return { ok: false, status: 404, error: "Notification not found" };
  }

  if (!notification.project) {
    return { ok: false, status: 404, error: "Associated project not found" };
  }

  if (notification.retryCount >= 3) {
    return { ok: false, status: 400, error: "Max retries (3) reached" };
  }

  let emailAttempted = false;
  let emailSucceeded = false;
  let inAppSucceeded = false;
  const errors: string[] = [];

  try {
    if (notification.channel === "EMAIL") {
      emailAttempted = true;
      const recipient = extractEmailRecipient(notification.recipient);

      if (!recipient) {
        errors.push("No email recipient found");
      } else if (await emailService.isSMTPConfigured()) {
        const msgText = `[DOST Region VIII] Retry notification for ${notification.project.cestCode}: ${notification.project.title}`;
        const result = await emailService.sendEmail({
          to: recipient,
          subject: `[DOST Region VIII] ${notification.project.cestCode} - ${(notification.triggerType || "").replace(/_/g, " ")}`,
          text: msgText,
          html: `<p>${msgText}</p>`,
        });

        if (result.success) {
          emailSucceeded = true;
        } else {
          errors.push(result.message);
        }
      } else {
        errors.push("SMTP not configured");
      }
    } else if (notification.channel === "IN_APP") {
      inAppSucceeded = true;
    } else {
      errors.push(`Unsupported channel: ${notification.channel}`);
    }
  } catch (error: any) {
    errors.push(error.message);
  }

  const attemptedDeliveries = [
    emailAttempted,
    notification.channel === "IN_APP",
  ].filter(Boolean).length;
  const successfulDeliveries = [emailSucceeded, inAppSucceeded].filter(
    Boolean,
  ).length;
  const newStatus =
    successfulDeliveries === 0
      ? "failed"
      : successfulDeliveries < attemptedDeliveries
        ? "partial"
        : "sent";
  const errorMsg = errors.length > 0 ? errors.join("; ") : null;

  const updated = await prisma.notificationLog.update({
    where: { id },
    data: {
      status: newStatus,
      retryCount: { increment: 1 },
      retriedAt: new Date(),
      errorMsg,
    },
    select: {
      id: true,
      status: true,
      retryCount: true,
      retriedAt: true,
      errorMsg: true,
    },
  });

  return { ok: true, notification: updated };
}
