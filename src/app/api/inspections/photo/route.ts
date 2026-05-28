import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import {
  buildContentDisposition,
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";
import { logger } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_INSPECTION_VIEW)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const itemId = req.nextUrl.searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const projectVisibility = getProjectVisibilityFilter({
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
  });

  const item = await (prisma as any).inspectionItem.findFirst({
    where: {
      id: itemId,
      report: {
        project: projectVisibility as any,
      },
    },
    select: {
      itemName: true,
      photoUrl: true,
    },
  });

  const storageRef = parseStorageObjectRef(item?.photoUrl);
  if (
    !item?.photoUrl ||
    !storageRef ||
    storageRef.bucket !== "uploads" ||
    !storageRef.filePath.startsWith("inspections/")
  ) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  try {
    const storedFile = await downloadStoredObject(item.photoUrl);
    const fileName = path.basename(storageRef.filePath);

    return new NextResponse(storedFile.buffer, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": storedFile.contentType,
        "Content-Disposition": buildContentDisposition(fileName, "inline"),
        "Content-Length": storedFile.buffer.length.toString(),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("Inspection photo download error:", error);
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
}
