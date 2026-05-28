import { supabaseAdmin } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";

const STORAGE_REF_PREFIX = "storage:";
const LEGACY_PUBLIC_PATH_SEGMENT = "/storage/v1/object/public/";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export type StorageObjectRef = {
  bucket: string;
  filePath: string;
};

export function buildStorageRef(bucket: string, filePath: string) {
  return `${STORAGE_REF_PREFIX}${bucket}/${filePath}`;
}

export function parseStorageRef(
  value: string | null | undefined,
): StorageObjectRef | null {
  if (!value?.startsWith(STORAGE_REF_PREFIX)) {
    return null;
  }

  const ref = value.slice(STORAGE_REF_PREFIX.length);
  const separatorIndex = ref.indexOf("/");
  if (separatorIndex === -1) {
    return null;
  }

  const bucket = ref.slice(0, separatorIndex);
  const filePath = ref.slice(separatorIndex + 1);
  if (!bucket || !filePath) {
    return null;
  }

  return { bucket, filePath };
}

export function parseLegacyPublicStorageUrl(
  value: string | null | undefined,
): StorageObjectRef | null {
  if (!value) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || !value.startsWith(supabaseUrl)) {
    return null;
  }

  try {
    const url = new URL(value);
    const markerIndex = url.pathname.indexOf(LEGACY_PUBLIC_PATH_SEGMENT);
    if (markerIndex === -1) {
      return null;
    }

    const objectPath = url.pathname.slice(
      markerIndex + LEGACY_PUBLIC_PATH_SEGMENT.length,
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
  } catch {
    return null;
  }
}

export function parseStorageObjectRef(
  value: string | null | undefined,
): StorageObjectRef | null {
  return parseStorageRef(value) || parseLegacyPublicStorageUrl(value);
}

export function normalizeStorageRef(value: string | null | undefined) {
  const ref = parseStorageObjectRef(value);
  return ref ? buildStorageRef(ref.bucket, ref.filePath) : value || null;
}

export function getStorageObjectPath(
  value: string | null | undefined,
  expectedBucket?: string,
) {
  const ref = parseStorageObjectRef(value);
  if (!ref) return null;
  if (expectedBucket && ref.bucket !== expectedBucket) return null;
  return ref.filePath;
}

export async function createSignedStorageUrl(
  value: string,
  ttlSeconds = SIGNED_URL_TTL_SECONDS,
) {
  const ref = parseStorageObjectRef(value);
  if (!ref) return null;

  const { data, error } = await supabaseAdmin.storage
    .from(ref.bucket)
    .createSignedUrl(ref.filePath, ttlSeconds);

  if (error || !data?.signedUrl) {
    logger.error("Failed to create signed storage URL:", error);
    return null;
  }

  return data.signedUrl;
}

export async function downloadStoredObject(value: string) {
  const ref = parseStorageObjectRef(value);
  if (!ref) {
    throw new Error("Invalid storage reference");
  }

  const { data, error } = await supabaseAdmin.storage
    .from(ref.bucket)
    .download(ref.filePath);
  if (error || !data) {
    throw new Error(error?.message || "Stored file could not be downloaded");
  }

  const buffer = Buffer.from(await data.arrayBuffer());
  return {
    buffer,
    contentType: data.type || "application/octet-stream",
    size: data.size,
    ref,
  };
}

function encodeRfc5987Value(value: string) {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function sanitizeContentDispositionFileName(fileName: string) {
  const normalized =
    fileName
      .replace(/[\u0000-\u001f\u007f]/g, "_")
      .replace(/[\\/]/g, "_")
      .trim()
      .slice(0, 180) || "download";

  const fallback =
    normalized
      .replace(/["\\;]/g, "_")
      .replace(/[^\x20-\x7E]/g, "_")
      .slice(0, 160) || "download";

  return { normalized, fallback };
}

export function buildContentDisposition(
  fileName: string,
  disposition: "attachment" | "inline" = "attachment",
) {
  const { normalized, fallback } = sanitizeContentDispositionFileName(fileName);
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987Value(normalized)}`;
}

export function buildAttachmentContentDisposition(fileName: string) {
  return buildContentDisposition(fileName, "attachment");
}
