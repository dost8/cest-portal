import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { canAccessProvince } from "@/lib/permissions";
import { invalidateFundUtilizationCache } from "@/lib/db-cache";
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

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing fund utilization records.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "fund utilization import file",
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
      const province = parseImportString(row, ["province"]);
      const year = parseImportNumber(row, ["year"]);
      const fundSource =
        parseImportString(row, ["fundSource", "fund source"]) || "CEST";

      if (!province) throw new Error("Province is required");
      if (!year) throw new Error("Year is required");
      if (!canAccessProvince(session.user as any, province)) {
        throw new Error(`Cannot manage fund utilization for ${province}`);
      }

      const payload = {
        projectTitle: parseImportString(row, ["projectTitle", "project title"]),
        implementingOffice: parseImportString(row, [
          "implementingOffice",
          "implementing office",
        ]),
        totalAllotment:
          parseImportNumber(row, ["totalAllotment", "total allotment"]) ?? 0,
        totalPlannedPS:
          parseImportNumber(row, ["totalPlannedPS", "total planned ps"]) ?? 0,
        totalPlannedMOOE:
          parseImportNumber(row, ["totalPlannedMOOE", "total planned mooe"]) ??
          0,
        totalPlannedCO:
          parseImportNumber(row, [
            "totalPlannedCO",
            "total planned co",
            "total planned capital outlay",
          ]) ?? 0,
        totalActualPS:
          parseImportNumber(row, ["totalActualPS", "total actual ps"]) ?? 0,
        totalActualMOOE:
          parseImportNumber(row, ["totalActualMOOE", "total actual mooe"]) ?? 0,
        totalActualCO:
          parseImportNumber(row, [
            "totalActualCO",
            "total actual co",
            "total actual capital outlay",
          ]) ?? 0,
        utilizationRate:
          parseImportNumber(row, ["utilizationRate", "utilization rate"]) ?? 0,
        status: parseImportString(row, ["status"]) || "DRAFT",
        remarks: parseImportString(row, ["remarks"]),
        preparedBy: session.user.id,
        preparedByName: session.user.name,
      };

      await prisma.fundUtilization.upsert({
        where: {
          province_year_fundSource: {
            province,
            year,
            fundSource,
          },
        },
        update: payload,
        create: {
          province,
          year,
          fundSource,
          ...payload,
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

  invalidateFundUtilizationCache();
  await logSpreadsheetImport(req, session as any, "fund-utilization", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
