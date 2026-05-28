import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canEditProject } from "@/lib/permissions";
import { invalidateProjectCache } from "@/lib/db-cache";
import { invalidateReportCaches } from "@/lib/cache";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

const MAX_BULK_PROJECTS = 100;

function normalizeIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((id) => sanitizeId(String(id || ""))).filter(Boolean)),
  ).slice(0, MAX_BULK_PROJECTS + 1);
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
      "Please sign in again before bulk-archiving projects.",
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
        { error: `Maximum ${MAX_BULK_PROJECTS} projects per bulk archive` },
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

    // Archive projects by setting their status to TERMINATED
    const result = await prisma.project.updateMany({
      where: { id: { in: ids } },
      data: { status: "TERMINATED" },
    });

    // Log the bulk archive action
    await prisma.auditLog.createMany({
      data: ids.map((id: string) => ({
        projectId: id,
        resourceId: id,
        userId: session.user.id,
        field: "status",
        oldValue: null,
        newValue: "TERMINATED",
      })),
    });

    invalidateProjectCache();
    invalidateReportCaches();

    await logSensitiveMutation(
      request,
      session as any,
      "PROJECT_BULK_ARCHIVE",
      "project",
      undefined,
      {
        count: result.count,
        projectIds: ids,
      },
    );

    return noStoreMutationJson({
      message: `Successfully archived ${result.count} projects`,
    });
  } catch (error) {
    logger.error("Bulk archive error:", error);
    return noStoreMutationJson(
      { error: "Failed to archive projects" },
      { status: 500 },
    );
  }
}
