import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  buildAttachmentContentDisposition,
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import { getScopedProvince, normalizeProvinceName } from "@/lib/permissions";
import { NextRequest, NextResponse } from "next/server";

function parseAttachmentLinks(value: string | null | undefined) {
  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function canAccessLogbookEntry(user: any, entry: { province?: string | null }) {
  const scopedProvince = getScopedProvince(user);
  if (!scopedProvince) return true;

  return (
    Boolean(entry.province) &&
    normalizeProvinceName(entry.province) === scopedProvince
  );
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.LOGBOOK_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ref = req.nextUrl.searchParams.get("ref");
  if (!ref) {
    return NextResponse.json(
      { error: "Attachment reference is required" },
      { status: 400 },
    );
  }

  const storageRef = parseStorageObjectRef(ref);
  if (
    !storageRef ||
    storageRef.bucket !== "uploads" ||
    !storageRef.filePath.startsWith("logbook/")
  ) {
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }

  const candidateEntries = await prisma.logbook.findMany({
    where: {
      attachmentLinks: {
        contains: ref,
      },
    },
    select: { id: true, province: true, attachmentLinks: true },
    take: 25,
  });
  const ownerEntry = candidateEntries.find(
    (entry) =>
      parseAttachmentLinks(entry.attachmentLinks).includes(ref) &&
      canAccessLogbookEntry(session.user, entry),
  );

  if (!ownerEntry) {
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }

  try {
    const storedFile = await downloadStoredObject(ref);
    const fileName = path.basename(storageRef.filePath);
    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Downloaded logbook attachment",
      resource: "Logbook",
      resourceId: ownerEntry.id,
      metadata: {
        fileName,
      },
      ipAddress,
      userAgent,
    });

    return new NextResponse(storedFile.buffer, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": storedFile.contentType,
        "Content-Disposition": buildAttachmentContentDisposition(fileName),
        "Content-Length": storedFile.buffer.length.toString(),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("Logbook attachment download error:", error);
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 },
    );
  }
}
