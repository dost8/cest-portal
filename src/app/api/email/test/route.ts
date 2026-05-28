/**
 * Email Testing API
 *
 * Admin-only endpoint to verify SMTP configuration.
 * Sends a test email with the official logo to a specified recipient.
 * Returns detailed success/failure logs for troubleshooting.
 */
import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { emailService } from "@/lib/email";
import { buildConfiguredTestEmail } from "@/lib/email-template-config";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeEmail } from "@/lib/sanitize";
import fs from "fs";
import path from "path";
import { logger } from "@/lib/logger";

function getClientIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const isAllowed = await checkRateLimit(
    `${session.user.id}:${getClientIp(req)}`,
    5,
    60_000,
    "email-test",
  );
  if (!isAllowed) {
    return noStoreMutationJson(
      { message: "Too many test email attempts" },
      { status: 429 },
    );
  }

  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before sending a test email.",
  );
  if (recentSessionError) {
    return recentSessionError;
  }

  try {
    const { recipient } = await req.json();
    const sanitizedRecipient = sanitizeEmail(
      typeof recipient === "string" ? recipient : "",
    );

    if (!sanitizedRecipient) {
      return noStoreMutationJson(
        { message: "A valid recipient email is required" },
        { status: 400 },
      );
    }

    const configStatus = await emailService.getConfigurationStatus();
    if (!configStatus.configured) {
      return noStoreMutationJson({
        success: false,
        message: "SMTP is not fully configured.",
        missing: configStatus.missing,
      });
    }

    const connectionTest = await emailService.testConnection();
    if (!connectionTest.success) {
      logger.warn("SMTP test connection failed", {
        userId: session.user.id,
        message: connectionTest.message,
      });

      return noStoreMutationJson({
        success: false,
        message: "SMTP connection test failed.",
      });
    }

    let logoBuffer: Buffer | null = null;
    try {
      const logoPath = path.join(process.cwd(), "public", "cest_logo.png");
      if (fs.existsSync(logoPath)) {
        logoBuffer = fs.readFileSync(logoPath);
      }
    } catch (error) {
      logger.warn("Failed to read logo for test email:", error);
    }

    const email = await buildConfiguredTestEmail(logoBuffer);

    const result = await emailService.sendEmail({
      to: sanitizedRecipient,
      subject: email.subject,
      text: email.text,
      html: email.html,
      attachments: email.attachments,
    });

    await logSensitiveMutation(
      req,
      session as any,
      "SMTP_TEST_EMAIL_SEND",
      "email-test",
      null,
      {
        recipient: sanitizedRecipient,
        success: result.success,
      },
    );

    if (!result.success) {
      logger.warn("SMTP test email failed", {
        userId: session.user.id,
        recipient: sanitizedRecipient,
        message: result.message,
        error: result.error,
      });
    }

    return noStoreMutationJson({
      success: result.success,
      message: result.success ? result.message : "Failed to send test email.",
    });
  } catch (error: any) {
    logger.warn("SMTP test email request failed", {
      userId: session.user.id,
      error: error instanceof Error ? error.message : String(error),
    });

    return noStoreMutationJson(
      {
        success: false,
        message: "Failed to send test email",
      },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const isAllowed = await checkRateLimit(
    `${session.user.id}:${getClientIp(req)}`,
    20,
    60_000,
    "email-test-status",
  );
  if (!isAllowed) {
    return noStoreMutationJson(
      { message: "Too many status checks" },
      { status: 429 },
    );
  }

  const configStatus = await emailService.getConfigurationStatus();
  const connectionTest = configStatus.configured
    ? await emailService.testConnection()
    : null;

  return noStoreMutationJson({
    configured: configStatus.configured,
    missing: configStatus.missing,
    connection: connectionTest
      ? {
          success: connectionTest.success,
          message: connectionTest.success
            ? connectionTest.message
            : "SMTP connection test failed.",
        }
      : null,
  });
}
