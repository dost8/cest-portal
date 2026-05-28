import "server-only";
import { createClient } from "@supabase/supabase-js";
import { logger } from "@/lib/logger";
import { buildStorageRef, parseStorageObjectRef } from "@/lib/storage-refs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
export const uploadsBucket = process.env.SUPABASE_UPLOADS_BUCKET || "uploads";

export const supabase = createClient(supabaseUrl, supabaseServiceKey);

export async function uploadFile(
  bucket: string,
  filePath: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  return uploadPrivateFile(bucket, filePath, buffer, contentType);
}

export async function uploadPrivateFile(
  bucket: string,
  filePath: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, buffer, {
      contentType,
      upsert: false,
    });

  if (error) throw new Error(`Upload failed: ${error.message}`);

  return buildStorageRef(bucket, filePath);
}

export async function deleteFile(
  bucket: string,
  filePath: string,
): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove([filePath]);
  if (error) logger.error(`Delete failed: ${error.message}`);
}

export async function deleteStoredFile(
  value: string | null | undefined,
): Promise<void> {
  const ref = parseStorageObjectRef(value);
  if (!ref) return;

  await deleteFile(ref.bucket, ref.filePath);
}
