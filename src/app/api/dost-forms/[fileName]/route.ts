import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import {
  DOST_FORMS_BUCKET,
  DOST_FORM_ALLOWED_EXTENSIONS,
  DOST_FORM_MAX_FILE_SIZE,
  getDOSTFormContentType,
  invalidateDOSTFormsCache,
  listDOSTForms,
  sanitizeDOSTFormFileName,
  toDOSTFormFile,
  toDOSTFormStorageKey,
} from "@/lib/dost-forms-storage";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";
import { buildAttachmentContentDisposition } from "@/lib/storage-refs";

function sanitizeFileName(fileName: string) {
  const normalized = path.basename(fileName);
  return normalized === fileName ? normalized : null;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ fileName: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { fileName } = await params;
  const decodedName = decodeURIComponent(fileName);
  const safeFileName = sanitizeFileName(decodedName);

  if (!safeFileName) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }

  const storageKey = toDOSTFormStorageKey(safeFileName);
  try {
    const { data, error } = await supabaseAdmin.storage
      .from(DOST_FORMS_BUCKET)
      .download(storageKey);

    if (error || !data) {
      if (error?.message?.toLowerCase().includes("not found")) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
      throw new Error(error?.message || "Download failed");
    }

    const fileBuffer = Buffer.from(await data.arrayBuffer());
    const contentType = getDOSTFormContentType(safeFileName);

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Length": fileBuffer.length.toString(),
        "Content-Disposition": buildAttachmentContentDisposition(safeFileName),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("Failed to serve DOST form:", error);
    return NextResponse.json(
      { error: "Unable to download file" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ fileName: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.DOST_FORMS_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { fileName } = await params;
  const decodedName = decodeURIComponent(fileName);
  const currentFileName = sanitizeFileName(decodedName);

  if (!currentFileName) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const nextRequestedName = String(formData.get("fileName") || "");
    const maybeFile = formData.get("file");
    const replacementFile =
      maybeFile instanceof File && maybeFile.size > 0 ? maybeFile : null;
    const nextFileName = sanitizeDOSTFormFileName(
      nextRequestedName,
      replacementFile?.name || currentFileName,
    );

    const currentStorageKey = toDOSTFormStorageKey(currentFileName);
    const nextStorageKey = toDOSTFormStorageKey(nextFileName);
    const extension = nextFileName.split(".").pop()?.toLowerCase() || "";

    if (!DOST_FORM_ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json(
        { error: "Unsupported file type" },
        { status: 400 },
      );
    }

    if (!replacementFile && currentFileName === nextFileName) {
      return NextResponse.json(
        { error: "No changes were provided" },
        { status: 400 },
      );
    }

    const validatedReplacement = replacementFile
      ? await validateUploadFile(replacementFile, {
          allowedExtensions: Array.from(DOST_FORM_ALLOWED_EXTENSIONS),
          maxBytes: DOST_FORM_MAX_FILE_SIZE,
          label: "DOST form",
        })
      : null;

    if (validatedReplacement && extension !== validatedReplacement.extension) {
      return NextResponse.json(
        {
          error: "Requested file name extension must match the uploaded file.",
        },
        { status: 400 },
      );
    }

    if (currentStorageKey !== nextStorageKey) {
      const existingForms = await listDOSTForms();
      if (existingForms.some((entry) => entry.name === nextFileName)) {
        return NextResponse.json(
          { error: "A form with that file name already exists" },
          { status: 409 },
        );
      }
    }

    if (replacementFile) {
      const uploadResult = await supabaseAdmin.storage
        .from(DOST_FORMS_BUCKET)
        .upload(nextStorageKey, validatedReplacement!.buffer, {
          contentType: getDOSTFormContentType(
            nextFileName,
            validatedReplacement!.contentType,
          ),
          upsert: currentStorageKey === nextStorageKey,
        });

      if (uploadResult.error) {
        if (uploadResult.error.message.toLowerCase().includes("exist")) {
          return NextResponse.json(
            { error: "A form with that file name already exists" },
            { status: 409 },
          );
        }
        throw new Error(uploadResult.error.message);
      }
    } else {
      const downloadResult = await supabaseAdmin.storage
        .from(DOST_FORMS_BUCKET)
        .download(currentStorageKey);

      if (downloadResult.error || !downloadResult.data) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }

      const existingBuffer = Buffer.from(
        await downloadResult.data.arrayBuffer(),
      );
      const uploadResult = await supabaseAdmin.storage
        .from(DOST_FORMS_BUCKET)
        .upload(nextStorageKey, existingBuffer, {
          contentType: getDOSTFormContentType(nextFileName),
          upsert: false,
        });

      if (uploadResult.error) {
        if (uploadResult.error.message.toLowerCase().includes("exist")) {
          return NextResponse.json(
            { error: "A form with that file name already exists" },
            { status: 409 },
          );
        }
        throw new Error(uploadResult.error.message);
      }
    }

    if (currentStorageKey !== nextStorageKey) {
      const removeResult = await supabaseAdmin.storage
        .from(DOST_FORMS_BUCKET)
        .remove([currentStorageKey]);

      if (removeResult.error) {
        throw new Error(removeResult.error.message);
      }
    }

    invalidateDOSTFormsCache();

    return NextResponse.json({
      message: "Form updated successfully",
      file: toDOSTFormFile({
        name: nextStorageKey,
        metadata: { size: validatedReplacement?.size },
      }),
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Failed to update DOST form:", error);
    return NextResponse.json(
      { error: "Failed to update form" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ fileName: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.DOST_FORMS_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { fileName } = await params;
  const decodedName = decodeURIComponent(fileName);
  const safeFileName = sanitizeFileName(decodedName);

  if (!safeFileName) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }

  try {
    const storageKey = toDOSTFormStorageKey(safeFileName);
    const { error } = await supabaseAdmin.storage
      .from(DOST_FORMS_BUCKET)
      .remove([storageKey]);

    if (error) {
      throw new Error(error.message);
    }

    invalidateDOSTFormsCache();

    return NextResponse.json({ message: "Form deleted successfully" });
  } catch (error) {
    logger.error("Failed to delete DOST form:", error);
    return NextResponse.json(
      { error: "Failed to delete form" },
      { status: 500 },
    );
  }
}
