import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

const MAX_BULK_NOTIFICATIONS = 50;

function normalizeIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((id) => sanitizeId(String(id || ""))).filter(Boolean)),
  ).slice(0, MAX_BULK_NOTIFICATIONS + 1);
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    }
    if (
      !hasPermission(
        session.user as any,
        Permissions.PROJECT_NOTIFICATIONS_MANAGE,
      )
    ) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }
    const recentSessionError = await requireRecentMutationSession(
      request,
      session as any,
      "Please sign in again before sending bulk project notifications.",
    );
    if (recentSessionError) return recentSessionError;

    const body = await request.json();
    const ids = normalizeIds(body.ids);
    const type = String(body.type || "");
    if (ids.length === 0 || !["reminder", "deadline"].includes(type)) {
      return noStoreMutationJson({ error: "Invalid request" }, { status: 400 });
    }
    if (ids.length > MAX_BULK_NOTIFICATIONS) {
      return noStoreMutationJson(
        {
          error: `Maximum ${MAX_BULK_NOTIFICATIONS} projects per bulk notification`,
        },
        { status: 400 },
      );
    }

    // Get projects with leader emails
    const projects = await prisma.project.findMany({
      where: {
        id: { in: ids },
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
        secondaryProjectLeaderEmail: true,
        province: true,
        status: true,
        semestralDeadline: true,
        liquidationDueDate: true,
        dostFunding: true,
      },
    });

    if (projects.length !== ids.length) {
      return noStoreMutationJson(
        { error: "One or more projects are outside your access scope" },
        { status: 403 },
      );
    }

    // Create notification logs
    const triggerType =
      type === "reminder" ? "SEMESTRAL_REMINDER" : "LIQUIDATION_DEADLINE";
    const notifications = projects.flatMap((project) => {
      const recipients = Array.from(
        new Set(
          [
            project.projectLeaderEmail,
            project.secondaryProjectLeaderEmail,
          ].filter(Boolean),
        ),
      ) as string[];

      return recipients.map((recipient) => ({
        projectId: project.id,
        triggerType,
        channel: "EMAIL",
        recipient,
        status: "pending",
      }));
    });

    if (notifications.length === 0) {
      return noStoreMutationJson(
        { error: "No projects with valid emails found" },
        { status: 400 },
      );
    }

    await prisma.notificationLog.createMany({
      data: notifications,
    });

    // Send actual emails
    const { sendEmail } = await import("@/lib/email");
    const { buildConfiguredEmailTemplate } = await import(
      "@/lib/email-template-config"
    );

    let sentCount = 0;
    let failedCount = 0;

    for (const project of projects) {
      const recipients = Array.from(
        new Set(
          [
            project.projectLeaderEmail,
            project.secondaryProjectLeaderEmail,
          ].filter(Boolean),
        ),
      ) as string[];

      for (const recipient of recipients) {
        try {
          const templateType =
            type === "reminder"
              ? ("SEMESTRAL_DUE" as const)
              : ("LIQUIDATION_DUE" as const);
          const template = await buildConfiguredEmailTemplate(templateType, {
            cestCode: project.cestCode || "",
            title: project.title || "",
            implementingAgency: project.implementingAgency || "",
            projectLeader: project.projectLeader || "",
            province: project.province || "",
            status: project.status || "",
            semestralDeadline: project.semestralDeadline
              ? new Date(project.semestralDeadline).toISOString()
              : null,
            liquidationDueDate: project.liquidationDueDate
              ? new Date(project.liquidationDueDate).toISOString()
              : null,
            dostFunding: project.dostFunding || 0,
          });

          const result = await sendEmail({
            to: recipient,
            subject: template.subject,
            html: template.html,
          });

          if (result.success) {
            sentCount++;
            await prisma.notificationLog.updateMany({
              where: {
                projectId: project.id,
                recipient,
                status: "pending",
                triggerType,
              },
              data: { status: "sent" },
            });
          } else {
            failedCount++;
            await prisma.notificationLog.updateMany({
              where: {
                projectId: project.id,
                recipient,
                status: "pending",
                triggerType,
              },
              data: { status: "failed", errorMsg: result.message },
            });
          }
        } catch (emailError: any) {
          failedCount++;
          await prisma.notificationLog.updateMany({
            where: {
              projectId: project.id,
              recipient,
              status: "pending",
              triggerType,
            },
            data: {
              status: "failed",
              errorMsg: emailError.message || "Send failed",
            },
          });
        }
      }
    }

    await logSensitiveMutation(
      request,
      session as any,
      "PROJECT_BULK_NOTIFY",
      "project-notification",
      undefined,
      {
        type,
        projects: ids.length,
        recipients: notifications.length,
        sent: sentCount,
        failed: failedCount,
      },
    );

    return noStoreMutationJson({
      message: `Sent ${sentCount} notifications (${failedCount} failed)`,
      sent: sentCount,
      failed: failedCount,
      total: notifications.length,
    });
  } catch (error) {
    logger.error("Bulk notify error:", error);
    return noStoreMutationJson(
      { error: "Failed to schedule notifications" },
      { status: 500 },
    );
  }
}
