import { NextRequest, NextResponse } from "next/server";
import type { Session } from "next-auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

export const DEFAULT_SPREADSHEET_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_SPREADSHEET_IMPORT_MAX_ROWS = 1000;

type ImportSession = Session & {
  user: Session["user"] & {
    id: string;
    role?: string | null;
    email?: string | null;
    rememberMe?: boolean;
    trackedSessionId?: string | null;
  };
};

function normalizeHeaders(headers?: HeadersInit) {
  const normalized: Record<string, string> = {};
  if (!headers) return normalized;

  new Headers(headers).forEach((value, key) => {
    normalized[key] = value;
  });

  return normalized;
}

export function noStoreImportJson(payload: unknown, init?: ResponseInit) {
  return NextResponse.json(payload, {
    ...init,
    headers: {
      ...normalizeHeaders(init?.headers),
      "Cache-Control": "no-store",
    },
  });
}

export async function requireRecentImportSession(
  req: NextRequest,
  session: ImportSession,
  message = "Please sign in again before importing data.",
) {
  if (await hasRecentActiveAppSession(req, session)) return null;
  return noStoreImportJson({ error: message, message }, { status: 403 });
}

export async function validateSpreadsheetImportFile(
  value: FormDataEntryValue | null,
  options: {
    label?: string;
    maxBytes?: number;
    allowedExtensions?: readonly string[];
  } = {},
): Promise<
  { file: File; error?: never } | { error: NextResponse; file?: never }
> {
  if (!(value instanceof File)) {
    return {
      error: noStoreImportJson(
        { error: "No file provided", message: "No file provided" },
        { status: 400 },
      ),
    };
  }

  try {
    await validateUploadFile(value, {
      allowedExtensions: options.allowedExtensions ?? ["csv", "xlsx"],
      maxBytes: options.maxBytes ?? DEFAULT_SPREADSHEET_IMPORT_MAX_BYTES,
      label: options.label ?? "import file",
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return {
        error: noStoreImportJson(
          { error: error.message, message: error.message },
          { status: error.status },
        ),
      };
    }

    return {
      error: noStoreImportJson(
        { error: "Invalid import file", message: "Invalid import file" },
        { status: 400 },
      ),
    };
  }

  return { file: value };
}

export function enforceSpreadsheetImportRowLimit(
  rows: unknown[],
  maxRows = DEFAULT_SPREADSHEET_IMPORT_MAX_ROWS,
) {
  if (rows.length <= maxRows) return null;

  const message = `Import contains too many rows. Maximum allowed is ${maxRows}.`;
  return noStoreImportJson({ error: message, message }, { status: 413 });
}

export async function logSpreadsheetImport(
  req: NextRequest,
  session: ImportSession,
  resource: string,
  metadata: Record<string, unknown> = {},
) {
  const { ipAddress, userAgent } = extractRequestInfo(req);
  await logActivity({
    userId: session.user.id,
    action: "DATA_IMPORT",
    resource,
    metadata: {
      role: session.user.role ?? null,
      email: session.user.email ?? null,
      ...metadata,
    },
    ipAddress,
    userAgent,
  });
}
