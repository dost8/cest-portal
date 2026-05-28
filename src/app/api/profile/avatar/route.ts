import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  deleteStoredFile,
  uploadPrivateFile,
  uploadsBucket,
} from "@/lib/supabase";
import { logActivity, extractRequestInfo } from "@/lib/activity-logger";
import { resolveActiveAppSession } from "@/lib/session-auth";
import { logger } from "@/lib/logger";
import { getAvatarUrl } from "@/lib/avatar-url";
import {
  createStorageFileName,
  FileValidationError,
  validateUploadFile,
} from "@/lib/file-security";
import {
  downloadStoredObject,
  parseStorageObjectRef,
} from "@/lib/storage-refs";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const ALLOWED_AVATAR_EXTENSIONS = [
  "gif",
  "jpg",
  "jpeg",
  "png",
  "webp",
] as const;
const ALLOWED_AVATAR_MIME_TYPES = [
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const activeSession = await resolveActiveAppSession(req, session);
  if (!activeSession)
    return NextResponse.json(
      { message: "Session revoked or expired" },
      { status: 401 },
    );

  const targetUserId =
    req.nextUrl.searchParams.get("userId") || session.user.id;
  const user = await prisma.user.findFirst({
    where: { id: targetUserId, active: true, deleted: false },
    select: { id: true, avatar: true },
  });

  if (!user?.avatar) {
    return NextResponse.json({ message: "Avatar not found" }, { status: 404 });
  }

  const storageRef = parseStorageObjectRef(user.avatar);
  if (
    !storageRef ||
    storageRef.bucket !== uploadsBucket ||
    !storageRef.filePath.startsWith("avatars/")
  ) {
    return NextResponse.json({ message: "Avatar not found" }, { status: 404 });
  }

  try {
    const storedFile = await downloadStoredObject(user.avatar);
    return new NextResponse(storedFile.buffer, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": storedFile.contentType,
        "Content-Length": storedFile.buffer.length.toString(),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("Avatar download error:", error);
    return NextResponse.json({ message: "Avatar not found" }, { status: 404 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const activeSession = await resolveActiveAppSession(req, session);
  if (!activeSession)
    return NextResponse.json(
      { message: "Session revoked or expired" },
      { status: 401 },
    );

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { message: "No file provided" },
        { status: 400 },
      );
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_AVATAR_EXTENSIONS,
      allowedMimeTypes: ALLOWED_AVATAR_MIME_TYPES,
      maxBytes: MAX_AVATAR_SIZE,
      label: "avatar",
    });

    const filename = createStorageFileName(
      session.user.id,
      upload.extension === "jpeg" ? "jpg" : upload.extension,
    );
    const previousUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { avatar: true },
    });
    if (previousUser?.avatar) {
      await deleteStoredFile(previousUser.avatar);
    }

    const avatarRef = await uploadPrivateFile(
      uploadsBucket,
      `avatars/${filename}`,
      upload.buffer,
      upload.contentType,
    );
    const avatarUrl = getAvatarUrl(session.user.id, avatarRef);

    await prisma.user.update({
      where: { id: session.user.id },
      data: { avatar: avatarRef },
    });

    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Uploaded avatar",
      resource: "profile",
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ avatarUrl });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }

    logger.error("Avatar upload error:", error);
    return NextResponse.json(
      { message: "Failed to upload avatar" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const activeSession = await resolveActiveAppSession(req, session);
  if (!activeSession)
    return NextResponse.json(
      { message: "Session revoked or expired" },
      { status: 401 },
    );

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
    });
    if (user?.avatar) {
      await deleteStoredFile(user.avatar);
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { avatar: null },
    });

    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "Removed avatar",
      resource: "profile",
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ message: "Avatar removed successfully" });
  } catch (error) {
    logger.error("Avatar removal error:", error);
    return NextResponse.json(
      { message: "Failed to remove avatar" },
      { status: 500 },
    );
  }
}
