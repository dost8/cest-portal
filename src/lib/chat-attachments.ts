import { supabaseAdmin } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";

const CHAT_ATTACHMENT_PREFIX = "storage:";
const CHAT_ATTACHMENT_TTL_SECONDS = 60 * 60;
const LEGACY_PUBLIC_PATH_SEGMENT = "/storage/v1/object/public/";

export type AttachmentWithUrl = {
  fileUrl: string;
};

export function buildChatAttachmentRef(bucket: string, filePath: string) {
  return `${CHAT_ATTACHMENT_PREFIX}${bucket}/${filePath}`;
}

export function parseChatAttachmentRef(fileUrl: string) {
  if (!fileUrl.startsWith(CHAT_ATTACHMENT_PREFIX)) {
    return null;
  }

  const ref = fileUrl.slice(CHAT_ATTACHMENT_PREFIX.length);
  const separatorIndex = ref.indexOf("/");
  if (separatorIndex === -1) {
    return null;
  }

  return {
    bucket: ref.slice(0, separatorIndex),
    filePath: ref.slice(separatorIndex + 1),
  };
}

export function parseLegacyChatAttachmentUrl(fileUrl: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return null;
  }

  if (
    !fileUrl.startsWith(supabaseUrl) ||
    !fileUrl.includes(LEGACY_PUBLIC_PATH_SEGMENT)
  ) {
    return null;
  }

  const pathStart = fileUrl.indexOf(LEGACY_PUBLIC_PATH_SEGMENT);
  if (pathStart === -1) {
    return null;
  }

  const objectPath = fileUrl.slice(
    pathStart + LEGACY_PUBLIC_PATH_SEGMENT.length,
  );
  const separatorIndex = objectPath.indexOf("/");
  if (separatorIndex === -1) {
    return null;
  }

  const bucket = objectPath.slice(0, separatorIndex);
  const filePath = decodeURIComponent(objectPath.slice(separatorIndex + 1));

  if (!bucket || !filePath) {
    return null;
  }

  return { bucket, filePath };
}

export function normalizeChatAttachmentUrl(fileUrl: string) {
  const storageRef = parseChatAttachmentRef(fileUrl);
  if (storageRef) {
    return fileUrl;
  }

  const legacyRef = parseLegacyChatAttachmentUrl(fileUrl);
  if (legacyRef) {
    return buildChatAttachmentRef(legacyRef.bucket, legacyRef.filePath);
  }

  return fileUrl;
}

export async function resolveChatAttachmentUrl(fileUrl: string) {
  const normalizedUrl = normalizeChatAttachmentUrl(fileUrl);
  const parsed = parseChatAttachmentRef(normalizedUrl);
  if (!parsed) {
    return fileUrl;
  }

  const { data, error } = await supabaseAdmin.storage
    .from(parsed.bucket)
    .createSignedUrl(parsed.filePath, CHAT_ATTACHMENT_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    logger.error("Failed to create signed chat attachment URL:", error);
    return fileUrl;
  }

  return data.signedUrl;
}

export async function resolveChatAttachment<T extends AttachmentWithUrl>(
  attachment: T,
): Promise<T> {
  return {
    ...attachment,
    fileUrl: await resolveChatAttachmentUrl(attachment.fileUrl),
  };
}

export async function resolveChatAttachments<T extends AttachmentWithUrl>(
  attachments: T[],
): Promise<T[]> {
  return Promise.all(
    attachments.map((attachment) => resolveChatAttachment(attachment)),
  );
}
