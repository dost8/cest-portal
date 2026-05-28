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
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { supabaseAdmin } from "@/lib/supabase-server";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const files = await listDOSTForms();
    return NextResponse.json({ files });
  } catch (error) {
    logger.error("Failed to list DOST forms:", error);
    return NextResponse.json(
      { error: "Failed to load forms" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.DOST_FORMS_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const requestedName = String(formData.get("fileName") || "");

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { error: "A file is required" },
        { status: 400 },
      );
    }

    if (file.size > DOST_FORM_MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File exceeds the 25MB limit" },
        { status: 400 },
      );
    }

    const fileName = sanitizeDOSTFormFileName(requestedName, file.name);
    const extension = fileName.split(".").pop()?.toLowerCase() || "";
    if (!DOST_FORM_ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json(
        { error: "Unsupported file type" },
        { status: 400 },
      );
    }

    const storageKey = toDOSTFormStorageKey(fileName);
    const existingForms = await listDOSTForms();
    if (existingForms.some((entry) => entry.name === fileName)) {
      return NextResponse.json(
        { error: "A form with that file name already exists" },
        { status: 409 },
      );
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: Array.from(DOST_FORM_ALLOWED_EXTENSIONS),
      maxBytes: DOST_FORM_MAX_FILE_SIZE,
      label: "DOST form",
    });

    if (extension !== upload.extension) {
      return NextResponse.json(
        {
          error: "Requested file name extension must match the uploaded file.",
        },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin.storage
      .from(DOST_FORMS_BUCKET)
      .upload(storageKey, upload.buffer, {
        contentType: getDOSTFormContentType(fileName, upload.contentType),
        upsert: false,
      });

    if (error) {
      if (error.message.toLowerCase().includes("exist")) {
        return NextResponse.json(
          { error: "A form with that file name already exists" },
          { status: 409 },
        );
      }
      throw new Error(error.message);
    }

    invalidateDOSTFormsCache();

    return NextResponse.json(
      {
        message: "Form uploaded successfully",
        file: toDOSTFormFile({
          name: data.path.split("/").pop() || storageKey,
          metadata: { size: upload.size },
        }),
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Failed to upload DOST form:", error);
    return NextResponse.json(
      { error: "Failed to upload form" },
      { status: 500 },
    );
  }
}
