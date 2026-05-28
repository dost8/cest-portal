import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { canDeleteProject, canEditProject } from "@/lib/permissions";
import { logger } from "@/lib/logger";
import { deleteStoredFile } from "@/lib/supabase";

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string; itemId: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { category, itemName, description, rating, remarks, sortOrder } = body;

  try {
    const existing = await (prisma as any).inspectionItem.findUnique({
      where: { id: params.itemId },
      include: {
        report: {
          include: {
            project: {
              select: { id: true, province: true, projectLeaderEmail: true },
            },
          },
        },
      },
    });
    if (!existing)
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canEditProject(currentUser as any, existing.report.project as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const item = await (prisma as any).inspectionItem.update({
      where: { id: params.itemId },
      data: {
        ...(category && { category }),
        ...(itemName && { itemName }),
        description: description ?? undefined,
        ...(rating && { rating }),
        remarks: remarks ?? undefined,
        ...(sortOrder !== undefined && { sortOrder }),
      },
    });
    return NextResponse.json(item);
  } catch (error) {
    logger.error("PATCH item error:", error);
    return NextResponse.json(
      { error: "Failed to update item" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  props: { params: Promise<{ id: string; itemId: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const existing = await (prisma as any).inspectionItem.findUnique({
      where: { id: params.itemId },
      include: {
        report: {
          include: {
            project: {
              select: { id: true, province: true, projectLeaderEmail: true },
            },
          },
        },
      },
    });
    if (!existing)
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canDeleteProject(currentUser as any, existing.report.project as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await deleteStoredFile(existing.photoUrl);
    await (prisma as any).inspectionItem.delete({
      where: { id: params.itemId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("DELETE item error:", error);
    return NextResponse.json(
      { error: "Failed to delete item" },
      { status: 500 },
    );
  }
}
