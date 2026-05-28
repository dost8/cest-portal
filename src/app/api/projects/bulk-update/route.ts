import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canEditProject } from "@/lib/permissions";
import { invalidateProjectCache } from "@/lib/db-cache";
import { invalidateReportCaches } from "@/lib/cache";
import { applyCompletedProjectLiquidationRule } from "@/lib/project-status";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import {
  donationStatuses,
  liquidationStatuses,
  projectStatuses,
} from "@/lib/types";
import { sanitizeId } from "@/lib/sanitize";

const MAX_BULK_PROJECTS = 100;
const ALLOWED_FIELDS = [
  "status",
  "liquidationStatus",
  "donationStatus",
] as const;

function normalizeIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((id) => sanitizeId(String(id || ""))).filter(Boolean)),
  ).slice(0, MAX_BULK_PROJECTS + 1);
}

function validateUpdates(updates: unknown) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return null;
  }

  const input = updates as Record<string, unknown>;
  const invalidFields = Object.keys(input).filter(
    (field) => !ALLOWED_FIELDS.includes(field as any),
  );
  if (invalidFields.length > 0) {
    throw new Error(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  const data: Partial<Record<(typeof ALLOWED_FIELDS)[number], string>> = {};

  if ("status" in input) {
    const status = String(input.status || "").toUpperCase();
    if (!projectStatuses.includes(status as any))
      throw new Error("Invalid project status");
    data.status = status;
  }
  if ("liquidationStatus" in input) {
    const liquidationStatus = String(
      input.liquidationStatus || "",
    ).toUpperCase();
    if (!liquidationStatuses.includes(liquidationStatus as any))
      throw new Error("Invalid liquidation status");
    data.liquidationStatus = liquidationStatus;
  }
  if ("donationStatus" in input) {
    const donationStatus = String(input.donationStatus || "").toUpperCase();
    if (!donationStatuses.includes(donationStatus as any))
      throw new Error("Invalid donation status");
    data.donationStatus = donationStatus;
  }

  return Object.keys(data).length > 0 ? data : null;
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    }
    const recentSessionError = await requireRecentMutationSession(
      request,
      session as any,
      "Please sign in again before bulk-updating projects.",
    );
    if (recentSessionError) return recentSessionError;

    const body = await request.json();
    const ids = normalizeIds(body.ids);
    if (ids.length === 0) {
      return noStoreMutationJson(
        { error: "Invalid project IDs" },
        { status: 400 },
      );
    }
    if (ids.length > MAX_BULK_PROJECTS) {
      return noStoreMutationJson(
        { error: `Maximum ${MAX_BULK_PROJECTS} projects per bulk update` },
        { status: 400 },
      );
    }

    let updates: Partial<
      Record<(typeof ALLOWED_FIELDS)[number], string>
    > | null;
    try {
      updates = validateUpdates(body.updates);
    } catch (error) {
      return noStoreMutationJson(
        {
          error:
            error instanceof Error ? error.message : "Invalid project updates",
        },
        { status: 400 },
      );
    }
    if (!updates) {
      return noStoreMutationJson(
        { error: "No valid update fields provided" },
        { status: 400 },
      );
    }

    const projects = await prisma.project.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        province: true,
        projectLeaderEmail: true,
        secondaryProjectLeaderEmail: true,
        status: true,
        liquidationStatus: true,
        ...Object.fromEntries(Object.keys(updates).map((key) => [key, true])),
      },
    });

    if (projects.length !== ids.length) {
      return noStoreMutationJson(
        { error: "One or more projects were not found" },
        { status: 404 },
      );
    }

    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };

    if (
      !projects.every((project) =>
        canEditProject(currentUser as any, project as any),
      )
    ) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }

    // Create audit log entries for changes
    const auditEntries: {
      projectId: string;
      resourceId: string;
      userId: string;
      field: string;
      oldValue: string;
      newValue: string;
    }[] = [];
    const projectUpdatesById = new Map(
      projects.map((project) => [
        project.id,
        applyCompletedProjectLiquidationRule({
          status: (updates.status as string | undefined) ?? project.status,
          liquidationStatus:
            (updates.liquidationStatus as string | undefined) ??
            project.liquidationStatus,
        }),
      ]),
    );

    for (const project of projects) {
      const resolvedUpdates = projectUpdatesById.get(project.id);
      const nextValues = {
        ...updates,
        ...(resolvedUpdates && updates.status !== undefined
          ? { liquidationStatus: resolvedUpdates.liquidationStatus }
          : {}),
      };

      for (const [field, newValue] of Object.entries(nextValues)) {
        const oldValue = project[field as keyof typeof project];
        if (oldValue !== newValue) {
          auditEntries.push({
            projectId: project.id,
            resourceId: project.id,
            userId: session.user.id,
            field,
            oldValue: oldValue ? String(oldValue) : "",
            newValue: newValue ? String(newValue) : "",
          });
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      // Update projects
      for (const project of projects) {
        const resolvedUpdates = projectUpdatesById.get(project.id);
        const nextValues = {
          ...updates,
          ...(resolvedUpdates && updates.status !== undefined
            ? { liquidationStatus: resolvedUpdates.liquidationStatus }
            : {}),
        };

        await tx.project.update({
          where: { id: project.id },
          data: nextValues,
        });
      }

      // Create audit logs
      if (auditEntries.length > 0) {
        await tx.auditLog.createMany({
          data: auditEntries,
        });
      }
    });

    invalidateProjectCache();
    invalidateReportCaches();

    await logSensitiveMutation(
      request,
      session as any,
      "PROJECT_BULK_UPDATE",
      "project",
      undefined,
      {
        count: ids.length,
        fields: Object.keys(updates),
        auditEntries: auditEntries.length,
      },
    );

    return noStoreMutationJson({
      message: `Successfully updated ${ids.length} projects`,
      auditEntries: auditEntries.length,
    });
  } catch (error) {
    logger.error("Bulk update error:", error);
    return noStoreMutationJson(
      { error: "Failed to update projects" },
      { status: 500 },
    );
  }
}
