import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { buildChatAttachmentRef } from "@/lib/chat-attachments";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";
import { logger } from "@/lib/logger";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "audio/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "video/mp4",
  "video/webm",
]);
const ALLOWED_EXTENSIONS = [
  "gif",
  "jpg",
  "jpeg",
  "m4a",
  "mp3",
  "mp4",
  "ogg",
  "pdf",
  "png",
  "txt",
  "webm",
  "webp",
] as const;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_EXTENSIONS,
      allowedMimeTypes: Array.from(ALLOWED_MIME_TYPES),
      maxBytes: MAX_FILE_SIZE,
      label: "attachment",
    });

    const fileName = createStorageFileName("attachment", upload.extension);
    const filePath = `chat-attachments/${session.user.id}/${fileName}`;
    const bucket = "chat-uploads";

    const { error } = await supabase.storage
      .from(bucket)
      .upload(filePath, upload.buffer, {
        contentType: upload.contentType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Upload failed: ${error.message}`);
    }

    return NextResponse.json({
      url: buildChatAttachmentRef(bucket, filePath),
      fileName: upload.safeOriginalName,
      fileType: upload.contentType,
      fileSize: upload.size,
    });
  } catch (error: any) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Upload error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload file" },
      { status: 500 },
    );
  }
}
