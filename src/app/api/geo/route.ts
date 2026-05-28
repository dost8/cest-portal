import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { Permissions } from "@/config/permissions";
import { canEditProject } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { invalidateProjectCache } from "@/lib/db-cache";
import { sanitizeString } from "@/lib/sanitize";

const geoUpdateSchema = z
  .object({
    projectId: z.string().trim().min(1).max(128),
    latitude: z.number().gte(-90).lte(90),
    longitude: z.number().gte(-180).lte(180),
    municipality: z.string().trim().max(120).optional(),
    barangay: z.string().trim().max(120).optional(),
    locationDescription: z.string().trim().max(240).optional(),
    geoTagMethod: z.enum([
      "GPS_DEVICE",
      "MOBILE_APP",
      "GOOGLE_MAPS",
      "ESTIMATED",
      "MAP_PIN",
      "BULK_UPLOAD",
    ]),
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

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return geoJson({ message: "Unauthorized" }, 401);
  if (!hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW)) {
    return geoJson({ message: "Forbidden" }, 403);
  }

  const body = await req.json().catch(() => null);
  const parsed = geoUpdateSchema.safeParse(body);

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
  if (!project) return geoJson({ message: "Project not found" }, 404);
  const currentUser = {
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
    permissions: session.user.permissions,
  };
  if (!canEditProject(currentUser as any, project as any)) {
    return geoJson({ message: "Forbidden" }, 403);
  }

  const updated = await prisma.project.update({
    where: { id: data.projectId },
    data: {
      latitude: data.latitude,
      longitude: data.longitude,
      municipality: sanitizeString(data.municipality || "", 120) || null,
      barangay: sanitizeString(data.barangay || "", 120) || null,
      locationDescription:
        sanitizeString(data.locationDescription || "", 240) || null,
      geoTagMethod: data.geoTagMethod,
      geoTaggedAt: new Date(),
      geoTaggedBy: session.user.name,
      geoReviewStatus: "NEEDS_REVIEW",
      geoReviewedAt: null,
      geoReviewedBy: null,
      geoReviewNotes: null,
    },
  });

  await prisma.auditLog.create({
    data: {
      projectId: data.projectId,
      resourceId: data.projectId,
      userId: session.user.id,
      field: "geo-coordinates",
      oldValue: project.latitude
        ? `${project.latitude},${project.longitude}`
        : null,
      newValue: `${data.latitude},${data.longitude}`,
    },
  });

  invalidateProjectCache(data.projectId);

  return geoJson(updated);
}
