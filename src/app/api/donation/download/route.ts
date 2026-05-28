import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";
import {
  buildAttachmentContentDisposition,
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";

const DOC_URL_FIELDS = {
  letterRequest: "letterRequestUrl",
  endorsement: "endorsementUrl",
  equipmentList: "equipmentListUrl",
  par: "parUrl",
  tafr: "tafrUrl",
  ptr: "ptrUrl",
  itr: "itrUrl",
} as const;

type DonationDocField = keyof typeof DOC_URL_FIELDS;

function isDonationDocField(value: string | null): value is DonationDocField {
  return Boolean(value && value in DOC_URL_FIELDS);
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.DONATION_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  const field = req.nextUrl.searchParams.get("field");

  if (!id || !isDonationDocField(field)) {
    return NextResponse.json(
      { error: "Donation document not found" },
      { status: 404 },
    );
  }

  const urlField = DOC_URL_FIELDS[field];
  const entry = await prisma.donationRegistry.findUnique({
    where: { id },
    select: {
      province: true,
      [urlField]: true,
    },
  } as any);

  if (!entry || !canAccessProvince(session.user as any, entry.province)) {
    return NextResponse.json(
      { error: "Donation document not found" },
      { status: 404 },
    );
  }

  const storedRef = entry[urlField] as string | null;
  const storageRef = parseStorageObjectRef(storedRef);
  if (
    !storedRef ||
    !storageRef ||
    storageRef.bucket !== "uploads" ||
    !storageRef.filePath.startsWith("donation-documents/")
  ) {
    return NextResponse.json(
      { error: "Donation document not found" },
      { status: 404 },
    );
  }

  try {
    const storedFile = await downloadStoredObject(storedRef);
    const fileName = path.basename(storageRef.filePath);
    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Downloaded donation document",
      resource: "DonationRegistry",
      resourceId: id,
      metadata: {
        field,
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
    logger.error("Donation document download error:", error);
    return NextResponse.json(
      { error: "Donation document not found" },
      { status: 404 },
    );
  }
}
