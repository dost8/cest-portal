import { auth } from "@/lib/auth";
import {
  invalidateDonationCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { deleteStoredFile, uploadPrivateFile } from "@/lib/supabase";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";
import { logger } from "@/lib/logger";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";

const DOC_URL_FIELDS = {
  letterRequest: "letterRequestUrl",
  endorsement: "endorsementUrl",
  equipmentList: "equipmentListUrl",
  par: "parUrl",
  tafr: "tafrUrl",
  ptr: "ptrUrl",
  itr: "itrUrl",
} as const;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "pdf",
  "png",
  "webp",
] as const;
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

async function syncProjectDonationStatus(itemId: string) {
  const updated = await prisma.donationRegistry.findUnique({
    where: { id: itemId },
    select: {
      projectId: true,
      letterRequest: true,
      endorsement: true,
      equipmentList: true,
      par: true,
      tafr: true,
      ptr: true,
      itr: true,
    },
  });

  if (!updated) return;

  const submittedCount = [
    updated.letterRequest,
    updated.endorsement,
    updated.equipmentList,
    updated.par,
    updated.tafr,
    updated.ptr,
    updated.itr,
  ].filter((value) => value === "SUBMITTED").length;

  await prisma.project.update({
    where: { id: updated.projectId },
    data: {
      donationStatus: submittedCount === 7 ? "DONATED" : "FOR_DONATION",
    },
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.DONATION_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const itemId = formData.get("itemId") as string;
    const field = formData.get("field") as string;

    if (!file || !itemId || !field) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (!(field in DOC_URL_FIELDS)) {
      return NextResponse.json({ error: "Invalid field" }, { status: 400 });
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_EXTENSIONS,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      maxBytes: MAX_FILE_SIZE,
      label: "donation document",
    });

    const fileName = createStorageFileName(
      `${itemId}-${field}`,
      upload.extension,
    );

    const existing = await prisma.donationRegistry.findUnique({
      where: { id: itemId },
      select: {
        projectId: true,
        province: true,
        letterRequestUrl: true,
        endorsementUrl: true,
        equipmentListUrl: true,
        parUrl: true,
        tafrUrl: true,
        ptrUrl: true,
        itrUrl: true,
      },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Donation entry not found" },
        { status: 404 },
      );
    }
    if (!canAccessProvince(session.user as any, existing.province)) {
      return NextResponse.json(
        { error: "Cannot manage entries outside your province" },
        { status: 403 },
      );
    }

    const urlField = DOC_URL_FIELDS[field as keyof typeof DOC_URL_FIELDS];
    await deleteStoredFile(existing[urlField]);

    const storageRef = await uploadPrivateFile(
      "uploads",
      `donation-documents/${fileName}`,
      upload.buffer,
      upload.contentType,
    );

    await prisma.donationRegistry.update({
      where: { id: itemId },
      data: {
        [field]: "SUBMITTED",
        [urlField]: storageRef,
      },
    });

    await syncProjectDonationStatus(itemId);
    invalidateDonationCache();
    invalidateProjectCache(existing.projectId);

    return NextResponse.json({
      success: true,
      fileName,
      filePath: `/api/donation/download?id=${encodeURIComponent(itemId)}&field=${encodeURIComponent(field)}`,
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
