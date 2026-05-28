import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { emailService } from "@/lib/email";
import { buildConfiguredEmailTemplate } from "@/lib/email-template-config";
import { type EmailTemplateType } from "@/lib/email-templates";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeEmail, sanitizeString } from "@/lib/sanitize";

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });

  if (
    !hasPermission(
      session.user as any,
      Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    )
  ) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before sending project emails.",
  );
  if (recentSessionError) return recentSessionError;

  const project = await prisma.project.findFirst({
    where: {
      id: params.id,
      ...(getProjectVisibilityFilter({
        id: session.user.id,
        role: session.user.role as any,
        province: session.user.province ?? undefined,
        email: session.user.email ?? undefined,
      }) as any),
    },
    select: {
      id: true,
      cestCode: true,
      title: true,
      implementingAgency: true,
      projectLeader: true,
      projectLeaderEmail: true,
      secondaryProjectLeader: true,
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

  if (!project)
    return noStoreMutationJson(
      { message: "Project not found" },
      { status: 404 },
    );

  const body = await req.json();
  const { templateType, recipient, customMessage } = body as {
    templateType: EmailTemplateType;
    recipient: string;
    customMessage?: string;
  };

  if (!templateType || !recipient) {
    return noStoreMutationJson(
      { message: "templateType and recipient are required" },
      { status: 400 },
    );
  }

  const validTypes: EmailTemplateType[] = [
    "SEMESTRAL_DUE",
    "SEMESTRAL_OVERDUE",
    "LIQUIDATION_DUE",
    "LIQUIDATION_OVERDUE",
    "TIMELINE_EXPIRY",
    "TIMELINE_EXPIRED",
    "GENERAL",
  ];

  if (!validTypes.includes(templateType)) {
    return noStoreMutationJson(
      { message: "Invalid templateType" },
      { status: 400 },
    );
  }

  const normalizedRecipient = sanitizeEmail(recipient);
  const allowedRecipients = new Set(
    [
      project.projectLeaderEmail,
      project.secondaryProjectLeaderEmail,
      project.agencyEmail,
    ]
      .map((email) => (email ? sanitizeEmail(email) : ""))
      .filter(Boolean),
  );
  if (!normalizedRecipient || !allowedRecipients.has(normalizedRecipient)) {
    return noStoreMutationJson(
      { message: "Recipient is not an authorized project contact" },
      { status: 403 },
    );
  }

  if (!(await emailService.isSMTPConfigured())) {
    return noStoreMutationJson(
      { message: "SMTP is not configured" },
      { status: 503 },
    );
  }

  const projectData = {
    cestCode: project.cestCode,
    title: project.title,
    implementingAgency: project.implementingAgency,
    projectLeader: project.projectLeader,
    projectLeaderEmail: project.projectLeaderEmail,
    secondaryProjectLeader: project.secondaryProjectLeader,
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

  const { subject, html, text } = await buildConfiguredEmailTemplate(
    templateType,
    projectData,
    customMessage ? sanitizeString(customMessage, 1000) : undefined,
  );

  const result = await emailService.sendEmail({
    to: normalizedRecipient,
    subject,
    html,
    text,
  });

  await prisma.notificationLog.create({
    data: {
      projectId: params.id,
      triggerType: templateType,
      channel: "EMAIL",
      recipient: normalizedRecipient,
      status: result.success ? "sent" : "failed",
      errorMsg: result.success ? null : result.message,
    },
  });

  if (!result.success) {
    return noStoreMutationJson({ message: result.message }, { status: 500 });
  }

  await logSensitiveMutation(
    req,
    session as any,
    "PROJECT_EMAIL_SEND",
    "project",
    params.id,
    {
      templateType,
      recipient: normalizedRecipient,
    },
  );

  return noStoreMutationJson({ message: "Email sent successfully", subject });
}
