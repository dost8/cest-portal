import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { canAccessProvince } from "@/lib/permissions";
import {
  invalidateDocChecklistCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import {
  parseImportBoolean,
  parseImportDate,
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

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing document checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "document checklist import file",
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
        throw new Error(`Cannot manage checklists for ${project.province}`);
      }

      const payload = {
        seqNo: parseImportNumber(row, ["seqNo", "seq no"]),
        dateReleased: parseImportDate(row, ["dateReleased", "date released"]),
        implementationStart: parseImportDate(row, [
          "implementationStart",
          "implementation start",
        ]),
        implementationEnd: parseImportString(row, [
          "implementationEnd",
          "implementation end",
        ]),
        afr: parseImportBoolean(row, ["afr"]),
        terminalReports: parseImportBoolean(row, [
          "terminalReports",
          "terminal reports",
        ]),
        par: parseImportBoolean(row, ["par"]),
        lep: parseImportBoolean(row, ["lep"]),
        personnelList: parseImportBoolean(row, [
          "personnelList",
          "personnel list",
        ]),
        rci: parseImportBoolean(row, ["rci"]),
        rd: parseImportBoolean(row, ["rd"]),
        copyOfOr: parseImportBoolean(row, ["copyOfOr", "copy of or", "cor"]),
        jev: parseImportBoolean(row, ["jev"]),
        insuranceWarranty: parseImportBoolean(row, [
          "insuranceWarranty",
          "insurance warranty",
        ]),
        scheduleAP: parseImportBoolean(row, ["scheduleAP", "schedule ap"]),
        reportIncome: parseImportBoolean(row, [
          "reportIncome",
          "report income",
        ]),
        certCompletion: parseImportBoolean(row, [
          "certCompletion",
          "cert completion",
        ]),
        form14: parseImportBoolean(row, ["form14", "form 14"]),
        status: parseImportString(row, ["status"]) || "PENDING",
        remarks: parseImportString(row, ["remarks"]),
        forDonation: parseImportString(row, ["forDonation", "for donation"]),
        acctAfr: parseImportBoolean(row, ["acctAfr", "acct afr"]),
        acctLep: parseImportBoolean(row, ["acctLep", "acct lep"]),
      };

      const existing = await prisma.liquidationDocChecklist.findUnique({
        where: { projectId: project.id },
        select: { id: true },
      });

      if (existing) {
        await prisma.liquidationDocChecklist.update({
          where: { id: existing.id },
          data: payload,
        });
      } else {
        await prisma.liquidationDocChecklist.create({
          data: {
            projectId: project.id,
            ...payload,
          },
        });
      }

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateDocChecklistCache();
  invalidateProjectCache();
  await logSpreadsheetImport(req, session as any, "document-checklists", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
