import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { canEditProject, getProjectVisibilityFilter } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";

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
    const { searchParams } = new URL(req.url);
    const limitParam = Number.parseInt(searchParams.get("limit") || "25", 10);
    const limit = Math.min(
      50,
      Math.max(1, Number.isFinite(limitParam) ? limitParam : 25),
    );

    const reports = await (prisma as any).inspectionReport.findMany({
      where: {
        projectId: params.id,
        project: getProjectVisibilityFilter({
          id: session.user.id,
          role: session.user.role as any,
          province: session.user.province ?? undefined,
          email: session.user.email ?? undefined,
        }) as any,
      },
      take: limit,
      select: {
        id: true,
        projectId: true,
        title: true,
        inspectedBy: true,
        inspectedAt: true,
        overallRating: true,
        remarks: true,
        createdAt: true,
        items: {
          orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
          select: {
            id: true,
            reportId: true,
            category: true,
            itemName: true,
            description: true,
            photoUrl: true,
            rating: true,
            remarks: true,
            sortOrder: true,
            createdAt: true,
          },
        },
      },
      orderBy: { inspectedAt: "desc" },
    });
    return NextResponse.json(reports.map(withInspectionPhotoRoutes));
  } catch (error) {
    logger.error("GET inspections error:", error);
    return NextResponse.json(
      { error: "Failed to load inspections" },
      { status: 500 },
    );
  }
}

export async function POST(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { title, inspectedBy, inspectedAt, overallRating, remarks } = body;

  if (!title || !inspectedBy) {
    return NextResponse.json(
      { error: "Title and inspector are required" },
      { status: 400 },
    );
  }

  const project = await prisma.project.findUnique({ where: { id: params.id } });
  if (!project)
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const currentUser = {
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
    permissions: session.user.permissions,
  };
  if (!canEditProject(currentUser as any, project as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const report = await (prisma as any).inspectionReport.create({
      data: {
        projectId: params.id,
        title,
        inspectedBy,
        inspectedAt: inspectedAt ? new Date(inspectedAt) : new Date(),
        overallRating: overallRating || "GOOD",
        remarks: remarks || null,
      },
      include: { items: true },
    });
    return NextResponse.json(report, { status: 201 });
  } catch (error) {
    logger.error("POST inspection error:", error);
    return NextResponse.json(
      { error: "Failed to create inspection" },
      { status: 500 },
    );
  }
}
