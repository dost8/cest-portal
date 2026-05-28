import { randomUUID } from "crypto";
import path from "path";

export class FileValidationError extends Error {
  status = 400;

  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

type ValidateUploadOptions = {
  allowedExtensions: readonly string[];
  allowedMimeTypes?: readonly string[];
  maxBytes: number;
  label?: string;
};

export type ValidatedUpload = {
  buffer: Buffer;
  contentType: string;
  extension: string;
  originalName: string;
  safeOriginalName: string;
  size: number;
};

const EXTENSION_MIME_TYPES: Record<string, string> = {
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  gif: "image/gif",
  heic: "image/heic",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  ogg: "audio/ogg",
  pdf: "application/pdf",
  png: "image/png",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  rtf: "application/rtf",
  txt: "text/plain",
  webm: "video/webm",
  webp: "image/webp",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};

const OOXML_EXTENSIONS = new Set(["docx", "xlsx", "pptx", "odt", "ods", "odp"]);
const LEGACY_OFFICE_EXTENSIONS = new Set(["doc", "xls", "ppt"]);
const TEXT_EXTENSIONS = new Set(["csv", "txt"]);

function startsWithBytes(buffer: Buffer, bytes: number[]) {
  if (buffer.length < bytes.length) return false;
  return bytes.every((byte, index) => buffer[index] === byte);
}

function isProbablyText(buffer: Buffer) {
  if (buffer.length === 0) return false;
  if (buffer.includes(0)) return false;

  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  let suspicious = 0;
  for (const byte of sample) {
    const isAllowedControl = byte === 9 || byte === 10 || byte === 13;
    if (byte < 32 && !isAllowedControl) suspicious += 1;
  }

  return suspicious / sample.length < 0.01;
}

function detectSignature(buffer: Buffer): string | null {
  if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46]))
    return "application/pdf";
  if (startsWithBytes(buffer, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "image/webp";
  if (
    startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
  )
    return "application/zip";
  if (startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
    return "application/x-cfb";
  if (buffer.subarray(0, 5).toString("ascii") === "{\\rtf")
    return "application/rtf";
  if (startsWithBytes(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return "video/webm";
  if (buffer.subarray(0, 4).toString("ascii") === "OggS") return "audio/ogg";
  if (
    buffer.subarray(0, 3).toString("ascii") === "ID3" ||
    startsWithBytes(buffer, [0xff, 0xfb])
  )
    return "audio/mpeg";

  const boxType =
    buffer.length >= 12 ? buffer.subarray(4, 8).toString("ascii") : "";
  const brand =
    buffer.length >= 12 ? buffer.subarray(8, 12).toString("ascii") : "";
  if (boxType === "ftyp") {
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand))
      return "image/heic";
    return "video/mp4";
  }

  return null;
}

function isSignatureCompatible(
  extension: string,
  detected: string | null,
  buffer: Buffer,
) {
  if (TEXT_EXTENSIONS.has(extension)) {
    return !detected && isProbablyText(buffer);
  }

  if (!detected) return false;
  if (OOXML_EXTENSIONS.has(extension)) return detected === "application/zip";
  if (LEGACY_OFFICE_EXTENSIONS.has(extension))
    return detected === "application/x-cfb";

  const expectedMime = EXTENSION_MIME_TYPES[extension];
  if (expectedMime === "audio/mp4") return detected === "video/mp4";
  if (extension === "zip") return detected === "application/zip";
  return detected === expectedMime;
}

export function getExtensionFromName(fileName: string) {
  return path
    .extname(fileName || "")
    .slice(1)
    .toLowerCase();
}

export function sanitizeUploadFileName(fileName: string, fallback = "upload") {
  const baseName = path.basename(fileName || fallback) || fallback;
  return (
    baseName
      .replace(/\.\./g, "")
      .replace(/[\\/:"*?<>|]/g, "_")
      .replace(/[^a-zA-Z0-9._ -]/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160) || fallback
  );
}

export function createStorageFileName(prefix: string, extension: string) {
  const safePrefix =
    prefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "file";
  return `${safePrefix}-${randomUUID()}.${extension}`;
}

export async function validateUploadFile(
  file: File,
  options: ValidateUploadOptions,
): Promise<ValidatedUpload> {
  const label = options.label || "file";
  if (!(file instanceof File) || file.size <= 0) {
    throw new FileValidationError(`A valid ${label} is required.`);
  }

  if (file.size > options.maxBytes) {
    throw new FileValidationError(`${label} exceeds the allowed size limit.`);
  }

  const originalName = file.name || label;
  const safeOriginalName = sanitizeUploadFileName(originalName, label);
  const extension = getExtensionFromName(safeOriginalName);
  const allowedExtensions = new Set(
    options.allowedExtensions.map((item) => item.toLowerCase()),
  );

  if (!extension || !allowedExtensions.has(extension)) {
    throw new FileValidationError(`Unsupported ${label} type.`);
  }

  if (
    options.allowedMimeTypes?.length &&
    file.type &&
    !options.allowedMimeTypes.includes(file.type)
  ) {
    throw new FileValidationError(`Unsupported ${label} type.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectSignature(buffer);

  if (!isSignatureCompatible(extension, detected, buffer)) {
    throw new FileValidationError(
      `${label} content does not match its file type.`,
    );
  }

  return {
    buffer,
    contentType:
      EXTENSION_MIME_TYPES[extension] ||
      file.type ||
      "application/octet-stream",
    extension,
    originalName,
    safeOriginalName,
    size: file.size,
  };
}
