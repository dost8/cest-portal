import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";
import { logger } from "@/lib/logger";
import {
  buildAttachmentContentDisposition,
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";
import { extractHeadersInfo, logActivity } from "@/lib/activity-logger";

const db = prisma as any;

export async function GET(
  req: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session || !session.user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const doc = await db.checklistDocument.findUnique({
    where: { id: params.id },
    include: {
      checklist: { select: { project: { select: { province: true } } } },
    },
  });

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  if (
    !canAccessProvince(session.user as any, doc.checklist?.project?.province)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const storageRef = parseStorageObjectRef(doc.filePath);
    if (
      !storageRef ||
      storageRef.bucket !== "uploads" ||
      !storageRef.filePath.startsWith("doc-checklist/")
    ) {
      throw new Error("Invalid stored file reference");
    }

    const storedFile = await downloadStoredObject(doc.filePath);
    const { ipAddress, userAgent } = extractHeadersInfo(req.headers);
    await logActivity({
      userId: session.user.id,
      action: "Downloaded checklist document",
      resource: "ChecklistDocument",
      resourceId: doc.id,
      metadata: {
        originalName: doc.originalName,
        checklistId: doc.checklistId,
      },
      ipAddress,
      userAgent,
    });

    return new NextResponse(storedFile.buffer, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": doc.mimeType || storedFile.contentType,
        "Content-Disposition": buildAttachmentContentDisposition(
          doc.originalName,
        ),
        "Content-Length": storedFile.buffer.length.toString(),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("Document download error:", error);
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
