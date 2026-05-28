import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { canEditProject } from "@/lib/permissions";
import { logger } from "@/lib/logger";

export async function POST(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { category, itemName, description, rating, remarks, sortOrder } = body;

  if (!category || !itemName) {
    return NextResponse.json(
      { error: "Category and item name are required" },
      { status: 400 },
    );
  }

  try {
    const report = await (prisma as any).inspectionReport.findUnique({
      where: { id: params.id },
      include: {
        project: {
          select: { id: true, province: true, projectLeaderEmail: true },
        },
      },
    });
    if (!report)
      return NextResponse.json(
        { error: "Inspection report not found" },
        { status: 404 },
      );
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canEditProject(currentUser as any, report.project as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const item = await (prisma as any).inspectionItem.create({
      data: {
        reportId: params.id,
        category,
        itemName,
        description: description || null,
        rating: rating || "GOOD",
        remarks: remarks || null,
        sortOrder: sortOrder ?? 0,
      },
    });
    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    logger.error("POST inspection item error:", error);
    return NextResponse.json(
      { error: "Failed to create item" },
      { status: 500 },
    );
  }
}
