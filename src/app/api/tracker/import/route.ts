import { NextRequest } from "next/server";
import {
  TrackingRouteType,
  TrackingStatus,
  LogClassification,
} from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  parseImportRequiredString,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";

function resolveRouteType(value: string | null) {
  const normalized = (value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]+/g, "_");
  return normalized === TrackingRouteType.TO_INITIATED
    ? TrackingRouteType.TO_INITIATED
    : TrackingRouteType.PSTO_INITIATED;
}

function getInitialStatus(routeType: TrackingRouteType) {
  return routeType === TrackingRouteType.TO_INITIATED
    ? TrackingStatus.TO
    : TrackingStatus.PSTO;
}

async function generateDocumentNo() {
  const year = new Date().getFullYear();
  const prefix = `CEST-${year}-`;

  const lastDoc = await prisma.cestDocument.findFirst({
    where: { documentNo: { startsWith: prefix } },
    orderBy: { documentNo: "desc" },
    select: { documentNo: true },
  });

  let nextNumber = 1;
  if (lastDoc) {
    const parts = lastDoc.documentNo.split("-");
    const lastNum = Number(parts[parts.length - 1]);
    if (Number.isFinite(lastNum)) {
      nextNumber = lastNum + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(3, "0")}`;
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing tracker documents.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "tracker import file",
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceSpreadsheetImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];

    try {
      const title = parseImportRequiredString(row, [
        "title",
        "documentTitle",
        "document title",
      ]);
      const documentNo = parseImportString(row, [
        "documentNo",
        "document no",
        "code",
      ]);
      const formLink = parseImportString(row, [
        "formLink",
        "form link",
        "link",
      ]);
      const description = parseImportString(row, ["description", "remarks"]);
      const routeType = resolveRouteType(
        parseImportString(row, [
          "routeType",
          "route type",
          "workflow",
          "pathway",
          "initiatedBy",
          "initiated by",
        ]),
      );

      if (documentNo) {
        const existing = await prisma.cestDocument.findUnique({
          where: { documentNo },
          select: { id: true },
        });

        if (existing) {
          throw new Error(`Document number ${documentNo} already exists`);
        }
      }

      const nextDocumentNo = documentNo || (await generateDocumentNo());
      const initialStatus = getInitialStatus(routeType);

      await prisma.cestDocument.create({
        data: {
          documentNo: nextDocumentNo,
          title,
          description: description || undefined,
          formLink: formLink || undefined,
          routeType,
          origin: initialStatus,
          currentStatus: initialStatus,
          trackingLogs: {
            create: {
              fromStatus: initialStatus,
              toStatus: initialStatus,
              classification: LogClassification.INTERNAL,
              userId: session.user.id,
              name: session.user.name || "System",
              remarks: "Document Created via Import",
            },
          },
        },
      });

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  await logSpreadsheetImport(req, session as any, "tracker", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
