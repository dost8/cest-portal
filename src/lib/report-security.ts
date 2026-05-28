import { NextRequest, NextResponse } from "next/server";
import type { Session } from "next-auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

const REPORT_IMPORT_ALLOWED_EXTENSIONS = new Set([".csv", ".xlsx"]);
const REPORT_IMPORT_ALLOWED_TYPES = new Set([
  "",
  "application/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
]);

export const MAX_REPORT_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_REPORT_IMPORT_ROWS = 1000;

type ReportSession = Session & {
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

export function noStoreJson(payload: unknown, init?: ResponseInit) {
  return NextResponse.json(payload, {
    ...init,
    headers: {
      ...normalizeHeaders(init?.headers),
      "Cache-Control": "no-store",
    },
  });
}

export async function requireRecentReportSession(
  req: NextRequest,
  session: ReportSession,
) {
  const isRecent = await hasRecentActiveAppSession(req, session);
  if (isRecent) return null;

  return noStoreJson(
    {
      error:
        "Recent session required. Please sign in again before changing reports.",
    },
    { status: 403 },
  );
}

export async function validateReportImportFile(
  value: FormDataEntryValue | null,
): Promise<
  { file: File; error?: never } | { error: NextResponse; file?: never }
> {
  if (!(value instanceof File)) {
    return {
      error: noStoreJson({ error: "No file provided" }, { status: 400 }),
    };
  }

  if (value.size <= 0) {
    return {
      error: noStoreJson({ error: "Import file is empty" }, { status: 400 }),
    };
  }

  if (value.size > MAX_REPORT_IMPORT_FILE_SIZE_BYTES) {
    return {
      error: noStoreJson(
        { error: "Import file is too large. Maximum size is 5 MB." },
        { status: 413 },
      ),
    };
  }

  const lowerName = value.name.toLowerCase();
  const hasAllowedExtension = Array.from(REPORT_IMPORT_ALLOWED_EXTENSIONS).some(
    (extension) => lowerName.endsWith(extension),
  );
  const hasAllowedType = REPORT_IMPORT_ALLOWED_TYPES.has(
    value.type.toLowerCase(),
  );

  if (!hasAllowedExtension || !hasAllowedType) {
    return {
      error: noStoreJson(
        { error: "Unsupported import file. Upload a CSV or XLSX spreadsheet." },
        { status: 415 },
      ),
    };
  }

  try {
    await validateUploadFile(value, {
      allowedExtensions: ["csv", "xlsx"],
      maxBytes: MAX_REPORT_IMPORT_FILE_SIZE_BYTES,
      label: "report import file",
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return {
        error: noStoreJson({ error: error.message }, { status: error.status }),
      };
    }
    return {
      error: noStoreJson(
        { error: "Invalid report import file" },
        { status: 400 },
      ),
    };
  }

  return { file: value };
}

export function enforceReportImportRowLimit(rows: unknown[]) {
  if (rows.length <= MAX_REPORT_IMPORT_ROWS) return null;

  return noStoreJson(
    {
      error: `Import contains too many rows. Maximum allowed is ${MAX_REPORT_IMPORT_ROWS}.`,
    },
    { status: 413 },
  );
}

export async function logReportChange(
  req: NextRequest,
  session: ReportSession,
  action: string,
  metadata: Record<string, unknown> = {},
) {
  const { ipAddress, userAgent } = extractRequestInfo(req);
  await logActivity({
    userId: session.user.id,
    action,
    resource: "quarterly-report",
    metadata: {
      role: session.user.role ?? null,
      email: session.user.email ?? null,
      ...metadata,
    },
    ipAddress,
    userAgent,
  });
}
