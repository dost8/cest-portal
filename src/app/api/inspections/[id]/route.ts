import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import {
  canDeleteProject,
  canEditProject,
  getProjectVisibilityFilter,
} from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import { deleteStoredFile } from "@/lib/supabase";

function withInspectionPhotoRoutes<
  T extends { items?: Array<{ id: string; photoUrl: string | null }> },
>(report: T): T {
  return {
    ...report,
    items: (report.items || []).map((item) => ({
      ...item,
      photoUrl: item.photoUrl
        ? `/api/inspections/photo?itemId=${encodeURIComponent(item.id)}`
        : null,
    })),
  };
}

export async function GET(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session.user as any, Permissions.PROJECT_INSPECTION_VIEW)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const report = await (prisma as any).inspectionReport.findUnique({
      where: { id: params.id },
      include: {
        items: { orderBy: [{ category: "asc" }, { sortOrder: "asc" }] },
        project: {
          select: { id: true, province: true, projectLeaderEmail: true },
        },
      },
    });
    if (!report)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const visibilityFilter = getProjectVisibilityFilter({
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    });
    if (Object.keys(visibilityFilter).length > 0 && !report.project) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (Object.keys(visibilityFilter).length > 0) {
      const matchesProvince =
        !visibilityFilter.province ||
        visibilityFilter.province === report.project?.province;
      const matchesLeader =
        !visibilityFilter.projectLeaderEmail ||
        visibilityFilter.projectLeaderEmail ===
          report.project?.projectLeaderEmail;
      if (!matchesProvince || !matchesLeader) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }
    return NextResponse.json(withInspectionPhotoRoutes(report));
  } catch (error) {
    logger.error("GET inspection error:", error);
    return NextResponse.json(
      { error: "Failed to load inspection" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { title, inspectedBy, inspectedAt, overallRating, remarks } = body;

  try {
    const existing = await (prisma as any).inspectionReport.findUnique({
      where: { id: params.id },
      include: {
        project: {
          select: { id: true, province: true, projectLeaderEmail: true },
        },
      },
    });
    if (!existing)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canEditProject(currentUser as any, existing.project as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const report = await (prisma as any).inspectionReport.update({
      where: { id: params.id },
      data: {
        ...(title && { title }),
        ...(inspectedBy && { inspectedBy }),
        ...(inspectedAt && { inspectedAt: new Date(inspectedAt) }),
        ...(overallRating && { overallRating }),
        remarks: remarks ?? undefined,
      },
      include: {
        items: { orderBy: [{ category: "asc" }, { sortOrder: "asc" }] },
      },
    });
    return NextResponse.json(withInspectionPhotoRoutes(report));
  } catch (error) {
    logger.error("PATCH inspection error:", error);
    return NextResponse.json(
      { error: "Failed to update inspection" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const existing = await (prisma as any).inspectionReport.findUnique({
      where: { id: params.id },
      include: {
        project: {
          select: { id: true, province: true, projectLeaderEmail: true },
        },
        items: { select: { photoUrl: true } },
      },
    });
    if (!existing)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canDeleteProject(currentUser as any, existing.project as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await Promise.all(
      (existing.items || []).map((item: { photoUrl: string | null }) =>
        deleteStoredFile(item.photoUrl),
      ),
    );
    await (prisma as any).inspectionReport.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("DELETE inspection error:", error);
    return NextResponse.json(
      { error: "Failed to delete inspection" },
      { status: 500 },
    );
  }
}
