import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { invalidateProjectCache } from "@/lib/db-cache";
import { canEditProject } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { sanitizeString } from "@/lib/sanitize";

const geoReviewSchema = z
  .object({
    projectId: z.string().trim().min(1).max(128),
    status: z.enum(["UNREVIEWED", "VERIFIED", "NEEDS_REVIEW", "REJECTED"]),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

function geoJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return geoJson({ message: "Unauthorized" }, 401);
  }

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW) ||
    !hasPermission(session.user as any, Permissions.PROJECT_EDIT)
  ) {
    return geoJson({ message: "Forbidden" }, 403);
  }

  const parsed = geoReviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return geoJson(
      { message: "Validation failed", errors: parsed.error.flatten() },
      400,
    );
  }

  const data = parsed.data;
  const project = await prisma.project.findUnique({
    where: { id: data.projectId, deleted: false },
  });

  if (!project) {
    return geoJson({ message: "Project not found" }, 404);
  }

  if (project.latitude == null || project.longitude == null) {
    return geoJson(
      { message: "Project has no exact coordinates to review" },
      400,
    );
  }

  if (!canEditProject(session.user as any, project as any)) {
    return geoJson({ message: "Forbidden" }, 403);
  }

  const nextNotes = sanitizeString(data.notes || "", 1000) || null;
  const updated = await prisma.project.update({
    where: { id: data.projectId },
    data: {
      geoReviewStatus: data.status,
      geoReviewedAt: new Date(),
      geoReviewedBy: session.user.name,
      geoReviewNotes: nextNotes,
    },
    select: {
      id: true,
      geoReviewStatus: true,
      geoReviewedAt: true,
      geoReviewedBy: true,
      geoReviewNotes: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      projectId: data.projectId,
      resourceId: data.projectId,
      userId: session.user.id,
      field: "geo-review-status",
      oldValue: (project as any).geoReviewStatus || "UNREVIEWED",
      newValue: data.status,
    },
  });

  invalidateProjectCache(data.projectId);

  return geoJson({
    ...updated,
    geoReviewedAt: updated.geoReviewedAt?.toISOString() ?? null,
  });
}
