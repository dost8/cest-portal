import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { emailService } from "@/lib/email";
import { buildConfiguredEmailTemplate } from "@/lib/email-template-config";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { invalidateNotificationLogCache } from "@/lib/db-cache";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeEmail, sanitizeId, sanitizeString } from "@/lib/sanitize";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(
      session.user as any,
      Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    )
  ) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const staleSessionResponse = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before sending notifications.",
  );
  if (staleSessionResponse) return staleSessionResponse;

  const body = await req.json().catch(() => null);
  const projectId = sanitizeString(String(body?.projectId || ""), 128);
  const channel = sanitizeString(String(body?.channel || ""), 20).toUpperCase();
  const recipient = sanitizeEmail(String(body?.recipient || ""));
  const message =
    typeof body?.message === "string"
      ? sanitizeString(body.message, 1000)
      : undefined;

  if (!projectId || !channel || !recipient) {
    return noStoreMutationJson(
      { message: "projectId, channel, and recipient are required" },
      { status: 400 },
    );
  }

  if (channel !== "EMAIL") {
    return noStoreMutationJson(
      { message: "Only email notifications are supported." },
      { status: 400 },
    );
  }

  // Accept either a project UUID/CUID or a CEST code
  let project: {
    id: string;
    cestCode: string;
    title: string;
    implementingAgency: string;
    projectLeader: string;
    projectLeaderEmail: string | null;
    secondaryProjectLeaderEmail: string | null;
    agencyEmail: string | null;
    province: string;
    status: string;
    liquidationStatus: string | null;
    semestralDeadline: Date | null;
    liquidationDueDate: Date | null;
    projectStart: Date | null;
    projectEnd: Date | null;
    dostFunding: number | null;
    amountLiquidated: number | null;
  } | null = null;
  const visibilityFilter = getProjectVisibilityFilter({
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
  });

  // Try lookup by ID first
  project = await prisma.project.findFirst({
    where: {
      id: sanitizeId(projectId),
      deleted: false,
      ...(visibilityFilter as any),
    },
    select: {
      id: true,
      cestCode: true,
      title: true,
      implementingAgency: true,
      projectLeader: true,
      projectLeaderEmail: true,
      secondaryProjectLeaderEmail: true,
      agencyEmail: true,
      province: true,
      status: true,
      liquidationStatus: true,
      semestralDeadline: true,
      liquidationDueDate: true,
      projectStart: true,
      projectEnd: true,
      dostFunding: true,
      amountLiquidated: true,
    },
  });

  // Fall back to lookup by CEST code (case-insensitive)
  if (!project) {
    project = await prisma.project.findFirst({
      where: {
        cestCode: { equals: projectId, mode: "insensitive" },
        deleted: false,
        ...(visibilityFilter as any),
      },
      select: {
        id: true,
        cestCode: true,
        title: true,
        implementingAgency: true,
        projectLeader: true,
        projectLeaderEmail: true,
        secondaryProjectLeaderEmail: true,
        agencyEmail: true,
        province: true,
        status: true,
        liquidationStatus: true,
        semestralDeadline: true,
        liquidationDueDate: true,
        projectStart: true,
        projectEnd: true,
        dostFunding: true,
        amountLiquidated: true,
      },
    });
  }

  if (!project) {
    return noStoreMutationJson(
      { message: "Project not found" },
      { status: 404 },
    );
  }

  const resolvedProjectId = project.id;
  const allowedRecipients = new Set(
    [
      project.projectLeaderEmail,
      project.secondaryProjectLeaderEmail,
      project.agencyEmail,
    ]
      .map((email) => (email ? sanitizeEmail(email) : ""))
      .filter(Boolean),
  );

  if (!allowedRecipients.has(recipient)) {
    return noStoreMutationJson(
      { message: "Recipient is not an authorized project contact" },
      { status: 403 },
    );
  }

  // Build the proper email template with full project details
  const projectData = {
    cestCode: project.cestCode,
    title: project.title,
    implementingAgency: project.implementingAgency,
    projectLeader: project.projectLeader,
    projectLeaderEmail: project.projectLeaderEmail,
    secondaryProjectLeaderEmail: project.secondaryProjectLeaderEmail,
    agencyEmail: project.agencyEmail,
    province: project.province,
    status: project.status,
    liquidationStatus: project.liquidationStatus,
    semestralDeadline: project.semestralDeadline?.toISOString() ?? null,
    liquidationDueDate: project.liquidationDueDate?.toISOString() ?? null,
    projectStart: project.projectStart?.toISOString() ?? null,
    projectEnd: project.projectEnd?.toISOString() ?? null,
    dostFunding: project.dostFunding,
    amountLiquidated: project.amountLiquidated,
  };

  const emailTemplate = await buildConfiguredEmailTemplate(
    "GENERAL",
    projectData,
    message || undefined,
  );

  let emailAttempted = false;
  let emailSucceeded = false;
  const errors: string[] = [];

  if (channel === "EMAIL") {
    emailAttempted = true;
    if (await emailService.isSMTPConfigured()) {
      try {
        const result = await emailService.sendEmail({
          to: recipient,
          subject: emailTemplate.subject,
          text: emailTemplate.text,
          html: emailTemplate.html,
        });
        if (!result.success) {
          errors.push(result.message);
        } else {
          emailSucceeded = true;
        }
      } catch (e: any) {
        errors.push(e.message);
      }
    } else {
      errors.push("SMTP not configured");
    }
  }

  const attemptedDeliveries = [emailAttempted].filter(Boolean).length;
  const successfulDeliveries = [emailSucceeded].filter(Boolean).length;
  const status =
    successfulDeliveries === 0
      ? "failed"
      : successfulDeliveries < attemptedDeliveries
        ? "partial"
        : "sent";
  const errorMsg = errors.length > 0 ? errors.join("; ") : null;

  const log = await prisma.notificationLog.create({
    data: {
      projectId: resolvedProjectId,
      triggerType: "MANUAL",
      channel: channel as any,
      recipient,
      status,
      errorMsg,
    },
  });

  invalidateNotificationLogCache();
  await logSensitiveMutation(
    req,
    session as any,
    "NOTIFICATION_MANUAL_SEND",
    "notification-log",
    log.id,
    {
      projectId: resolvedProjectId,
      channel,
      recipient,
      status,
    },
  );

  return noStoreMutationJson(log);
}
