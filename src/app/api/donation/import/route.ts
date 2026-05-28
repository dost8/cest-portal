import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { canAccessProvince } from "@/lib/permissions";
import {
  invalidateDonationCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import {
  parseImportNumber,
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

const DONATION_DOC_FIELDS = [
  "letterRequest",
  "endorsement",
  "equipmentList",
  "par",
  "tafr",
  "ptr",
  "itr",
] as const;

function getDonationStatus(
  entry: Record<(typeof DONATION_DOC_FIELDS)[number], string>,
) {
  const submittedCount = DONATION_DOC_FIELDS.filter(
    (field) => entry[field] === "SUBMITTED",
  ).length;
  return submittedCount === DONATION_DOC_FIELDS.length
    ? "DONATED"
    : "FOR_DONATION";
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.DONATION_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing donation records.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "donation import file",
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
      const projectId = parseImportString(row, ["projectId", "project id"]);
      const cestCode = parseImportString(row, ["cestCode", "cest code"]);
      if (!projectId && !cestCode)
        throw new Error("Project ID or CEST code is required");

      const project = await prisma.project.findFirst({
        where: {
          deleted: false,
          ...(projectId ? { id: projectId } : { cestCode: cestCode! }),
        },
        select: { id: true, province: true },
      });

      if (!project) throw new Error("Project not found");
      if (!canAccessProvince(session.user as any, project.province)) {
        throw new Error(
          `Cannot manage donation registry for ${project.province}`,
        );
      }

      const payload = {
        seqNo: parseImportNumber(row, ["seqNo", "seq no"]),
        province: project.province,
        letterRequest:
          parseImportString(row, ["letterRequest", "letter request"]) ||
          "NOT_SUBMITTED",
        endorsement: parseImportString(row, ["endorsement"]) || "NOT_SUBMITTED",
        equipmentList:
          parseImportString(row, ["equipmentList", "equipment list"]) ||
          "NOT_SUBMITTED",
        par: parseImportString(row, ["par"]) || "NOT_SUBMITTED",
        tafr: parseImportString(row, ["tafr"]) || "NOT_SUBMITTED",
        ptr: parseImportString(row, ["ptr"]) || "NOT_SUBMITTED",
        itr: parseImportString(row, ["itr"]) || "NOT_SUBMITTED",
        remarks: parseImportString(row, ["remarks"]),
      };

      const existing = await prisma.donationRegistry.findUnique({
        where: { projectId: project.id },
        select: { id: true },
      });

      if (existing) {
        await prisma.donationRegistry.update({
          where: { id: existing.id },
          data: payload,
        });
      } else {
        await prisma.donationRegistry.create({
          data: {
            projectId: project.id,
            ...payload,
          },
        });
      }

      await prisma.project.update({
        where: { id: project.id },
        data: {
          donationStatus: getDonationStatus(payload),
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

  invalidateDonationCache();
  invalidateProjectCache();
  await logSpreadsheetImport(req, session as any, "donation", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
