import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { emailService } from "@/lib/email";
import { buildConfiguredEmailTemplate } from "@/lib/email-template-config";
import { type EmailTemplateType } from "@/lib/email-templates";
import { format } from "date-fns";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { hasRecentActiveAppSession } from "@/lib/session-auth";
import { sanitizeEmail } from "@/lib/sanitize";

const TRIGGER_TO_TEMPLATE: Record<string, EmailTemplateType> = {
  SEMESTRAL_DEADLINE: "SEMESTRAL_DUE",
  SEMESTRAL_OVERDUE: "SEMESTRAL_OVERDUE",
  SEMESTRAL_REPORTING_DEADLINE: "SEMESTRAL_REPORTING_DUE",
  SEMESTRAL_REPORTING_OVERDUE: "SEMESTRAL_REPORTING_OVERDUE",
  LIQUIDATION_DEADLINE: "LIQUIDATION_DUE",
  LIQUIDATION_OVERDUE: "LIQUIDATION_OVERDUE",
  FUND_RELEASE: "GENERAL",
  TIMELINE_EXPIRY: "TIMELINE_EXPIRY",
  TIMELINE_EXPIRED: "TIMELINE_EXPIRED",
  EXTENSION_REMINDER: "GENERAL",
  EXTENSION_SUBMISSION_DUE: "GENERAL",
  EXTENSION_PROCESSING_WINDOW: "GENERAL",
  FUNDING_RENEWAL_REMINDER: "GENERAL",
  CONTINUED_FUNDING_SUBMISSION_DUE: "GENERAL",
  QUARTERLY_REPORT_DEADLINE: "QUARTERLY_REPORT_REMINDER",
  QUARTERLY_REPORT_URGENT: "QUARTERLY_REPORT_URGENT",
  LIQUIDATION_STATUS_CHANGE: "LIQUIDATION_STATUS_UPDATE",
};

const SAMPLE_PROJECT = {
  cestCode: "CEST-2024-001",
  title: "Sample CEST Project",
  implementingAgency: "Sample University",
  projectLeader: "Juan Dela Cruz",
  projectLeaderEmail: null,
  agencyEmail: null,
  province: "Leyte",
  status: "ONGOING",
  liquidationStatus: "UNLIQUIDATED",
  semestralDeadline: new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString(),
  semestralReportingDeadline: new Date(
    Date.now() + 14 * 24 * 60 * 60 * 1000,
  ).toISOString(),
  liquidationDueDate: new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString(),
  dateOfFundRelease: new Date().toISOString(),
  projectStart: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString(),
  projectEnd: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
  dostFunding: 500000,
  amountLiquidated: 0,
};

const TRIGGER_TEST_MESSAGES: Record<string, string> = {
  EXTENSION_REMINDER:
    "The project is approaching its end date. Please review whether a duration extension is needed and start preparing the required documents.",
  EXTENSION_SUBMISSION_DUE:
    "The recommended target for submitting a project extension request is now due. Please submit the extension request at least 3 months before the project end date.",
  EXTENSION_PROCESSING_WINDOW:
    "The project is within the final processing window before its end date. Please coordinate any pending extension processing immediately.",
  FUNDING_RENEWAL_REMINDER:
    "The project is approaching its end date. Please review whether renewal of funding or continued support is needed.",
  CONTINUED_FUNDING_SUBMISSION_DUE:
    "The recommended target for submitting continued funding requirements is now due. Please submit continued funding documents at least 2 months before the project end date.",
};

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "unknown";
  const isAllowed = await checkRateLimit(ip, 10, 60000);
  if (!isAllowed) {
    return NextResponse.json({ message: "Too many requests" }, { status: 429 });
  }

  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  if (!(await hasRecentActiveAppSession(req, session))) {
    return NextResponse.json(
      { message: "Please sign in again before sending test notifications." },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const channel =
    typeof body?.channel === "string" ? body.channel.trim().toUpperCase() : "";
  const recipient = sanitizeEmail(
    typeof body?.recipient === "string" ? body.recipient : "",
  );
  const triggerType =
    typeof body?.triggerType === "string" &&
    TRIGGER_TO_TEMPLATE[body.triggerType]
      ? body.triggerType
      : "";

  if (channel === "EMAIL") {
    if (!recipient) {
      return NextResponse.json(
        { message: "A valid email recipient is required." },
        { status: 400 },
      );
    }

    const configStatus = await emailService.getConfigurationStatus();
    if (!configStatus.configured) {
      return NextResponse.json({
        message: `SMTP not configured. Missing: ${configStatus.missing.join(", ")}`,
        status: "skipped",
      });
    }

    try {
      const templateType: EmailTemplateType =
        (triggerType && TRIGGER_TO_TEMPLATE[triggerType]) || "GENERAL";

      let emailData: any = SAMPLE_PROJECT;

      if (
        templateType === "QUARTERLY_REPORT_REMINDER" ||
        templateType === "QUARTERLY_REPORT_URGENT"
      ) {
        emailData = {
          quarter: "Q1",
          year: new Date().getFullYear(),
          deadline: format(
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            "MMMM d, yyyy",
          ),
          daysRemaining: 7,
        };
      } else if (templateType === "LIQUIDATION_STATUS_UPDATE") {
        emailData = {
          projectName: SAMPLE_PROJECT.title,
          oldStatus: "Pending",
          newStatus: "Approved",
          userName: session.user.name || "Admin User",
          province: SAMPLE_PROJECT.province,
          timestamp: new Date().toLocaleString(),
        };
      }

      const previewMessage = triggerType
        ? `[TEST] This is a preview of the "${triggerType}" notification rule.\n\n${TRIGGER_TEST_MESSAGES[triggerType] || ""}`.trim()
        : undefined;
      const email = await buildConfiguredEmailTemplate(
        templateType,
        emailData,
        previewMessage,
      );
      const result = await emailService.sendEmail({
        to: recipient,
        subject: `[TEST PREVIEW] ${email.subject}`,
        text: email.text,
        html: email.html,
      });

      if (result.success) {
        return NextResponse.json({
          message: "Test email sent via SMTP",
          status: "sent",
        });
      } else {
        return NextResponse.json(
          { message: result.message, status: "failed" },
          { status: 500 },
        );
      }
    } catch {
      return NextResponse.json(
        { message: "Failed to send test email", status: "failed" },
        { status: 500 },
      );
    }
  }

  return NextResponse.json(
    { message: "Only email test notifications are supported." },
    { status: 400 },
  );
}
