import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { deleteStoredFile, uploadPrivateFile } from "@/lib/supabase";
import { canEditProject } from "@/lib/permissions";
import { logger } from "@/lib/logger";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId } from "@/lib/sanitize";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["heic", "jpg", "jpeg", "png", "webp"] as const;
const ALLOWED_MIME_TYPES = [
  "image/heic",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  const staleSessionResponse = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before uploading inspection photos.",
  );
  if (staleSessionResponse) return staleSessionResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const itemId = sanitizeId(formData.get("itemId") as string);

    if (!file || !itemId) {
      return noStoreMutationJson(
        { error: "File and itemId are required" },
        { status: 400 },
      );
    }

    const item = await (prisma as any).inspectionItem.findUnique({
      where: { id: itemId },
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
    if (!item)
      return noStoreMutationJson(
        { error: "Inspection item not found" },
        { status: 404 },
      );
    const currentUser = {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
      permissions: session.user.permissions,
    };
    if (!canEditProject(currentUser as any, item.report.project as any)) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_EXTENSIONS,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      maxBytes: MAX_FILE_SIZE,
      label: "inspection photo",
    });
    const fileName = createStorageFileName(itemId, upload.extension);

    await deleteStoredFile(item.photoUrl);

    const photoRef = await uploadPrivateFile(
      "uploads",
      `inspections/${fileName}`,
      upload.buffer,
      upload.contentType,
    );
    const photoUrl = `/api/inspections/photo?itemId=${encodeURIComponent(itemId)}`;

    await (prisma as any).inspectionItem.update({
      where: { id: itemId },
      data: { photoUrl: photoRef },
    });

    await logSensitiveMutation(
      req,
      session as any,
      "INSPECTION_PHOTO_UPLOAD",
      "INSPECTION_ITEM",
      itemId,
      {
        projectId: item.report.project.id,
        fileSize: file.size,
        contentType: upload.contentType,
      },
    );

    return noStoreMutationJson({ success: true, photoUrl });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return noStoreMutationJson(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Inspection upload error:", error);
    return noStoreMutationJson({ error: "Upload failed" }, { status: 500 });
  }
}
