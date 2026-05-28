import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { uploadPrivateFile } from "@/lib/supabase";
import { getLogbookScopeFilter } from "@/lib/logbook-data";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [
  "csv",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "pdf",
  "png",
  "txt",
  "webp",
  "xls",
  "xlsx",
] as const;
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
const VALID_TYPES = new Set(["internal", "incoming", "outgoing"]);

export async function POST(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const itemId = formData.get("itemId") as string;
    const type = formData.get("type") as string;

    if (!file || !itemId || !type) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (!VALID_TYPES.has(type)) {
      return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    }

    const scopeFilter = getLogbookScopeFilter(session.user as any);
    const entry = await prisma.logbook.findFirst({
      where: {
        id: itemId,
        type,
        ...(scopeFilter ?? {}),
      },
      select: { id: true },
    });

    if (!entry) {
      return NextResponse.json(
        { error: "Logbook entry not found" },
        { status: 404 },
      );
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_EXTENSIONS,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      maxBytes: MAX_FILE_SIZE,
      label: "logbook attachment",
    });

    const fileName = createStorageFileName(itemId, upload.extension);

    const storageRef = await uploadPrivateFile(
      "uploads",
      `logbook/${fileName}`,
      upload.buffer,
      upload.contentType,
    );

    return NextResponse.json({
      success: true,
      fileName,
      originalName: upload.safeOriginalName,
      filePath: storageRef,
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Logbook upload error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
