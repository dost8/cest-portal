import { auth } from "@/lib/auth";
import { getDocChecklistDocumentEntries } from "@/lib/doc-checklist-data";
import {
  invalidateDocChecklistCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { deleteStoredFile, uploadPrivateFile } from "@/lib/supabase";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince, getScopedProvince } from "@/lib/permissions";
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
import { sanitizeString } from "@/lib/sanitize";

const db = prisma as any;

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

const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "text/csv",
] as const;

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILES_PER_UPLOAD = 5;

function withChecklistDocumentDownloadUrl<
  T extends { id: string; filePath?: string },
>(doc: T) {
  return {
    ...doc,
    filePath: `/api/doc-checklist/documents/${encodeURIComponent(doc.id)}`,
  };
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session || !session.user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const checklistId = searchParams.get("checklistId");
  const grouped = searchParams.get("grouped");

  // DATA_MANAGER: scope to their province
  const scopedProvince = getScopedProvince(session.user as any);
  if (grouped === "true") {
    const items = await getDocChecklistDocumentEntries(scopedProvince);
    return NextResponse.json(items);
  }

  const where: Record<string, unknown> = {};
  if (checklistId) {
    where.checklistId = checklistId;
  }
  if (scopedProvince)
    where.checklist = { project: { province: scopedProvince } };

  const documents = await db.checklistDocument.findMany({
    where: where as any,
    include: {
      checklist: {
        select: {
          id: true,
          project: { select: { title: true, province: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(documents.map(withChecklistDocumentDownloadUrl));
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before uploading checklist documents.",
  );
  if (recentSessionError) return recentSessionError;

  try {
    const formData = await req.formData();
    const files = formData.getAll("files") as File[];
    const checklistId = formData.get("checklistId") as string;
    const documentType =
      sanitizeString(String(formData.get("documentType") || ""), 80) || null;

    if (!checklistId) {
      return noStoreMutationJson(
        { error: "Checklist ID is required" },
        { status: 400 },
      );
    }

    if (!files || files.length === 0) {
      return noStoreMutationJson(
        { error: "At least one file is required" },
        { status: 400 },
      );
    }
    if (files.length > MAX_FILES_PER_UPLOAD) {
      return noStoreMutationJson(
        { error: `Upload at most ${MAX_FILES_PER_UPLOAD} files at a time` },
        { status: 400 },
      );
    }

    // Verify the checklist entry exists
    const checklist = await prisma.liquidationDocChecklist.findUnique({
      where: { id: checklistId },
      include: { project: { select: { province: true } } },
    });
    if (!checklist) {
      return noStoreMutationJson(
        { error: "Checklist entry not found" },
        { status: 404 },
      );
    }
    if (!canAccessProvince(session.user as any, checklist.project?.province)) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }

    const uploaded: any[] = [];

    for (const file of files) {
      const upload = await validateUploadFile(file, {
        allowedExtensions: ALLOWED_EXTENSIONS,
        allowedMimeTypes: ALLOWED_TYPES,
        maxBytes: MAX_FILE_SIZE,
        label: "checklist document",
      });
      const fileName = createStorageFileName(checklistId, upload.extension);
      const storageRef = await uploadPrivateFile(
        "uploads",
        `doc-checklist/${fileName}`,
        upload.buffer,
        upload.contentType,
      );

      const doc = await db.checklistDocument.create({
        data: {
          checklistId,
          fileName,
          originalName: upload.safeOriginalName,
          fileSize: upload.size,
          mimeType: upload.contentType,
          filePath: storageRef,
          documentType: documentType || null,
          uploadedBy: session.user.id,
          uploadedByName: session.user.name,
        },
      });

      uploaded.push(withChecklistDocumentDownloadUrl(doc));
    }

    invalidateDocChecklistCache();
    invalidateProjectCache(checklist.projectId || undefined);

    await logSensitiveMutation(
      req,
      session as any,
      "CHECKLIST_DOCUMENT_UPLOAD",
      "checklist-document",
      undefined,
      {
        checklistId,
        projectId: checklist.projectId,
        count: uploaded.length,
        documentType,
      },
    );
    return noStoreMutationJson(
      { success: true, documents: uploaded },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof FileValidationError) {
      return noStoreMutationJson(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Document upload error:", error);
    return noStoreMutationJson(
      { error: "Failed to upload documents" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting checklist documents.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return noStoreMutationJson(
      { error: "Document ID required" },
      { status: 400 },
    );
  }

  const doc = await db.checklistDocument.findUnique({
    where: { id },
    include: {
      checklist: {
        select: { projectId: true, project: { select: { province: true } } },
      },
    },
  });

  if (!doc) {
    return noStoreMutationJson(
      { error: "Document not found" },
      { status: 404 },
    );
  }

  if (
    !canAccessProvince(session.user as any, doc.checklist?.project?.province)
  ) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }

  await deleteStoredFile(doc.filePath);

  await db.checklistDocument.delete({ where: { id } });
  invalidateDocChecklistCache();
  invalidateProjectCache(doc.checklist?.projectId || undefined);

  await logSensitiveMutation(
    req,
    session as any,
    "CHECKLIST_DOCUMENT_DELETE",
    "checklist-document",
    id,
    {
      checklistId: doc.checklistId,
      projectId: doc.checklist?.projectId ?? null,
    },
  );
  return noStoreMutationJson({ success: true });
}
