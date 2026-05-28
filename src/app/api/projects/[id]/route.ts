import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { projectFormSchema } from "@/lib/types";
import {
  canDeleteProject,
  canEditProject,
  getProjectVisibilityFilter,
} from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { applyCompletedProjectLiquidationRule } from "@/lib/project-status";
import { invalidateProjectCache } from "@/lib/db-cache";
import { invalidateReportCaches } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { stripHtml } from "@/lib/plain-text";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

const LIQUIDATION_STATUS_ALIASES: Record<string, string> = {
  LIQUIDATED: "FULLY_LIQUIDATED",
  OVERDUE: "FOR_LIQUIDATION",
  "FULLY LIQUIDATED": "FULLY_LIQUIDATED",
  "PARTIALLY LIQUIDATED": "PARTIALLY_LIQUIDATED",
  "FOR LIQUIDATION": "FOR_LIQUIDATION",
  UNLIQUIDATED: "UNLIQUIDATED",
  CLEARED: "CLEARED",
};

function normalizeLiquidationStatus(value: unknown) {
  if (typeof value !== "string") return value;
  const normalized = value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return LIQUIDATION_STATUS_ALIASES[normalized] ?? value;
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session || !session.user)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  // Require project view permission.
  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: {
      notifications: {
        orderBy: { sentAt: "desc" },
        take: 50,
        select: {
          id: true,
          sentAt: true,
          triggerType: true,
          channel: true,
          recipient: true,
          status: true,
          retriedAt: true,
        },
      },
      auditLogs: {
        orderBy: { changedAt: "desc" },
        take: 50,
        select: {
          id: true,
          field: true,
          oldValue: true,
          newValue: true,
          changedAt: true,
          user: { select: { name: true } },
        },
      },
    },
  });

  if (!project || project.deleted)
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  const visibilityFilter = getProjectVisibilityFilter({
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
  });
  if (
    visibilityFilter.province &&
    visibilityFilter.province !== project.province
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  if (
    session.user.role === "PROJECT_LEADER" &&
    session.user.email !== project.projectLeaderEmail &&
    session.user.email !== project.secondaryProjectLeaderEmail
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const parsed_project = {
    ...project,
    technologyDeployed: JSON.parse(project.technologyDeployed || "[]"),
    cestEntryPoints: JSON.parse(project.cestEntryPoints || "[]"),
  };

  return NextResponse.json(parsed_project);
}

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });

  // 1. Fetch existing project first
  const existing = await prisma.project.findUnique({
    where: { id: params.id },
  });
  if (!existing || existing.deleted)
    return noStoreMutationJson({ message: "Not found" }, { status: 404 });

  // 2. Use helper for consistent permission + scope check
  if (!canEditProject(session.user as any, existing)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing projects.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const normalizedBody = {
    ...body,
    liquidationStatus: normalizeLiquidationStatus(body?.liquidationStatus),
  };

  // Validate using Zod
  const result = projectFormSchema.partial().safeParse(normalizedBody);

  if (!result.success) {
    logger.error(
      "Project PATCH validation error:",
      result.error.flatten().fieldErrors,
    );
    return noStoreMutationJson(
      {
        message: "Validation Error",
        errors: result.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = result.data;

  // Helper to safely convert Date strings to Date objects, allowing clearing of dates
  const toDate = (val: string | undefined | null) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    return new Date(val);
  };

  // Prepare data for Prisma
  const processedData: any = {
    ...data,
    title: data.title === undefined ? undefined : stripHtml(data.title),
    technologyDeployed: data.technologyDeployed
      ? JSON.stringify(data.technologyDeployed)
      : undefined,
    cestEntryPoints: data.cestEntryPoints
      ? JSON.stringify(data.cestEntryPoints)
      : undefined,
    // Date fields need explicit conversion from string (Zod) to Date (Prisma)
    dateOfFundRelease: toDate(data.dateOfFundRelease),
    projectStart: toDate(data.projectStart),
    projectEnd: toDate(data.projectEnd),
    semestralDeadline: toDate(data.semestralDeadline),
    // These fields are stored as plain strings because they may contain
    // free-form values like "Complied" or month-only dates.
    firstSemestralDeadline: data.firstSemestralDeadline,
    secondSemestralDeadline: data.secondSemestralDeadline,
    semestralReportingDeadline: toDate(data.semestralReportingDeadline),
    liquidationDueDate: toDate(data.liquidationDueDate),
    dateLiquidated: toDate(data.dateLiquidated),
  };

  const lifecycleData = applyCompletedProjectLiquidationRule({
    status: processedData.status ?? existing.status,
    liquidationStatus:
      processedData.liquidationStatus ?? existing.liquidationStatus,
  });
  processedData.status = lifecycleData.status;
  processedData.liquidationStatus = lifecycleData.liquidationStatus;

  // Audit Logging Logic
  const auditEntries: {
    field: string;
    oldValue: string | null;
    newValue: string | null;
  }[] = [];

  // We compare against `existing` for fields present in `processedData`
  for (const [key, newVal] of Object.entries(processedData)) {
    if (newVal === undefined) continue; // Skip undefined fields (not updated)

    const oldVal = (existing as any)[key];

    // Formatting for comparison
    let oldStr = oldVal != null ? String(oldVal) : null;
    let newStr = newVal != null ? String(newVal) : null;

    // Handle Date comparison specifically
    if (oldVal instanceof Date && newVal instanceof Date) {
      if (oldVal.getTime() === newVal.getTime()) continue;
      oldStr = oldVal.toISOString();
      newStr = newVal.toISOString();
    }

    if (oldStr !== newStr) {
      auditEntries.push({ field: key, oldValue: oldStr, newValue: newStr });
    }
  }

  let project;
  try {
    project = await prisma.project.update({
      where: { id: params.id },
      data: processedData,
    });
  } catch (e: any) {
    if (e.code === "P2002") {
      return noStoreMutationJson(
        { message: "A project with this CEST Code already exists." },
        { status: 409 },
      );
    }
    logger.error("Update project error:", e);
    return noStoreMutationJson(
      { message: "An error occurred while updating the project." },
      { status: 500 },
    );
  }

  if (auditEntries.length > 0) {
    await prisma.auditLog.createMany({
      data: auditEntries.map((entry) => ({
        projectId: params.id,
        userId: session.user.id,
        resourceId: params.id,
        ...entry,
      })),
    });
  }

  invalidateProjectCache(params.id);
  invalidateReportCaches();
  await logSensitiveMutation(
    req,
    session as any,
    "PROJECT_UPDATE",
    "project",
    project.id,
    {
      province: project.province,
      year: project.year,
      changedFields: auditEntries.map((entry) => entry.field),
    },
  );

  return noStoreMutationJson(project);
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });

  // 1. Fetch existing project first
  const existing = await prisma.project.findUnique({
    where: { id: params.id },
  });
  if (!existing)
    return noStoreMutationJson({ message: "Not found" }, { status: 404 });

  // 2. Use helper for consistent permission + scope check
  if (!canDeleteProject(session.user as any, existing)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting projects.",
  );
  if (recentSessionError) return recentSessionError;

  await prisma.project.update({
    where: { id: params.id },
    data: { deleted: true, deletedAt: new Date() },
  });

  invalidateProjectCache(params.id);
  invalidateReportCaches();
  await logSensitiveMutation(
    req,
    session as any,
    "PROJECT_DELETE",
    "project",
    params.id,
    {
      province: existing.province,
      year: existing.year,
    },
  );

  return noStoreMutationJson({ message: "Project deleted" });
}
