import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { invalidateLogbookCache } from "@/lib/db-cache";
import {
  getImportValue,
  parseImportNumber,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import { ensureTrackerDocumentForLogbookEntry } from "@/lib/logbook-tracker";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";
import { getScopedProvince, normalizeProvinceName } from "@/lib/permissions";

const VALID_TYPES = new Set(["internal", "incoming", "outgoing"]);

function toIsoDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing logbook entries.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "logbook import file",
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;
  const type = String(formData.get("type") || "internal");

  if (!VALID_TYPES.has(type)) {
    return noStoreImportJson(
      { error: "Invalid logbook type" },
      { status: 400 },
    );
  }

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceSpreadsheetImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };
  const scopedProvince = getScopedProvince(session.user as any);
  const importProvince =
    scopedProvince ?? normalizeProvinceName((session.user as any).province);

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      const date = toIsoDate(getImportValue(row, ["date"]));
      if (!date) throw new Error("Valid date is required");

      const payload = {
        type,
        province: importProvince,
        code: getImportValue(row, ["code"]),
        date,
        time: getImportValue(row, ["time"]) || "00:00:00",
        documentTitle: getImportValue(row, ["documentTitle", "document title"]),
        documentType: parseImportString(row, ["documentType", "document type"]),
        amount: parseImportNumber(row, ["amount"]),
        source: parseImportString(row, ["source"]),
        releasedBy: parseImportString(row, ["releasedBy", "released by"]),
        receivedBy: parseImportString(row, ["receivedBy", "received by"]),
        releasedTo: parseImportString(row, ["releasedTo", "released to"]),
        checkAda: parseImportString(row, ["checkAda", "check ada"]),
        dateReleasedCheck: toIsoDate(
          getImportValue(row, ["dateReleasedCheck", "date released check"]),
        ),
        proofLink: parseImportString(row, ["proofLink", "proof link"]),
        comment: parseImportString(row, ["comment"]),
        status:
          getImportValue(row, ["status"]) ||
          (type === "incoming"
            ? "Received"
            : type === "outgoing"
              ? "Done"
              : "Ongoing"),
        remarks: parseImportString(row, ["remarks"]),
        attachmentLinks: JSON.stringify([]),
      };

      if (!payload.code) throw new Error("Code is required");
      if (!payload.documentTitle) throw new Error("Document title is required");

      await prisma.$transaction(async (tx) => {
        const trackerCode = await ensureTrackerDocumentForLogbookEntry(tx, {
          code: payload.code,
          title: payload.documentTitle,
          remarks: payload.remarks,
          type,
          userId: session.user.id,
          userName: session.user.name || "System",
        });

        await tx.logbook.create({
          data: {
            ...payload,
            code: trackerCode,
          } as any,
        });
      });
      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateLogbookCache();
  await logSpreadsheetImport(req, session as any, "logbook", {
    type,
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
