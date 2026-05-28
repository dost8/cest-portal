import path from "path";
import { dbCache } from "@/lib/db-cache";
import { supabaseAdmin } from "@/lib/supabase-server";

export const DOST_FORMS_BUCKET =
  process.env.SUPABASE_DOST_FORMS_BUCKET || "dost-forms";

export const DOST_FORM_MAX_FILE_SIZE = 25 * 1024 * 1024;
const DOST_FORMS_LIST_TTL = 60 * 1000;
const DOST_FORMS_LIST_LIMIT = 1000;

export const DOST_FORM_ALLOWED_EXTENSIONS = new Set([
  "csv",
  "doc",
  "docx",
  "odp",
  "ods",
  "odt",
  "pdf",
  "pot",
  "potx",
  "pps",
  "ppsx",
  "ppt",
  "pptx",
  "rtf",
  "txt",
  "xls",
  "xlsx",
]);

const DOST_FORM_MIME_TYPES: Record<string, string> = {
  csv: "text/csv",
  doc: "application/msword",
  docm: "application/vnd.ms-word.document.macroEnabled.12",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odp: "application/vnd.oasis.opendocument.presentation",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odt: "application/vnd.oasis.opendocument.text",
  pdf: "application/pdf",
  pot: "application/vnd.ms-powerpoint",
  potx: "application/vnd.openxmlformats-officedocument.presentationml.template",
  pps: "application/vnd.ms-powerpoint",
  ppsx: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
  ppt: "application/vnd.ms-powerpoint",
  pptm: "application/vnd.ms-powerpoint.presentation.macroEnabled.12",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  rtf: "application/rtf",
  txt: "text/plain",
  xls: "application/vnd.ms-excel",
  xlsb: "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};

export type DOSTFormFile = {
  name: string;
  size: number;
  type: string;
  url: string;
};

export function getDOSTFormExtension(fileName: string) {
  return path.extname(fileName).slice(1).toLowerCase();
}

export function getDOSTFormContentType(
  fileName: string,
  fallback?: string | null,
) {
  const extension = getDOSTFormExtension(fileName);
  return (
    DOST_FORM_MIME_TYPES[extension] || fallback || "application/octet-stream"
  );
}

function sanitizeDOSTFormNamePart(fileName: string) {
  if (typeof fileName !== "string") return "";

  return path
    .basename(fileName)
    .replace(/\.\./g, "")
    .replace(/[\\/:"*?<>|]/g, "_")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 255);
}

export function sanitizeDOSTFormFileName(
  fileName: string,
  fallbackFileName?: string,
) {
  const safeFallback = sanitizeDOSTFormNamePart(fallbackFileName || "form");
  const sanitized = sanitizeDOSTFormNamePart(fileName || "");
  const candidate = sanitized || safeFallback || "form";
  const fallbackExt = path.extname(safeFallback);
  const currentExt = path.extname(candidate);

  if (!currentExt && fallbackExt) {
    return `${candidate}${fallbackExt}`;
  }

  return candidate;
}

export function toDOSTFormStorageKey(fileName: string) {
  return Buffer.from(fileName, "utf8").toString("base64url");
}

export function fromDOSTFormStorageKey(storageKey: string) {
  try {
    const decoded = Buffer.from(storageKey, "base64url").toString("utf8");
    if (toDOSTFormStorageKey(decoded) === storageKey) {
      return decoded;
    }
  } catch {
    // Falls back to legacy key formats below.
  }

  try {
    return decodeURIComponent(storageKey);
  } catch {
    return storageKey;
  }
}

export function toDOSTFormFile(entry: {
  name: string;
  metadata?: { size?: number } | null;
}) {
  const name = fromDOSTFormStorageKey(entry.name);

  return {
    name,
    size: entry.metadata?.size || 0,
    type: getDOSTFormExtension(name),
    url: `/api/dost-forms/${encodeURIComponent(name)}`,
  } satisfies DOSTFormFile;
}

export function sortDOSTForms(files: DOSTFormFile[]) {
  return [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

export async function listDOSTForms(): Promise<DOSTFormFile[]> {
  return dbCache.get(
    `dostForms:list:${DOST_FORMS_BUCKET}`,
    async () => {
      const { data, error } = await supabaseAdmin.storage
        .from(DOST_FORMS_BUCKET)
        .list("", {
          limit: DOST_FORMS_LIST_LIMIT,
        });

      if (error) {
        throw new Error(`Failed to list DOST forms: ${error.message}`);
      }

      return sortDOSTForms(
        (data || [])
          .filter((entry) => entry.name && !entry.name.startsWith("."))
          .map((entry) => toDOSTFormFile(entry)),
      );
    },
    DOST_FORMS_LIST_TTL,
  );
}

export function invalidateDOSTFormsCache() {
  dbCache.invalidate("dostForms:");
}
