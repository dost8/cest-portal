import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { canAccessProvince } from "@/lib/permissions";
import { budgetAllocationFormSchema } from "@/lib/types";
import { invalidateBudgetCache } from "@/lib/db-cache";
import {
  getImportValue,
  parseImportNumber,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import { normalizeBudgetProvince } from "@/lib/budget-data";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";

function validateBudgetBusinessRules(data: {
  allotted: number;
  actualUtilized: number;
}) {
  if (data.actualUtilized > data.allotted) {
    throw new Error("Actual utilized cannot exceed allotted amount");
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.BUDGET_MANAGE)) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing budget allocations.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "budget allocation import file",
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
      const rawProvince = getImportValue(row, ["province"]).trim();
      const normalizedProvince = normalizeBudgetProvince(rawProvince);

      if (!rawProvince) {
        throw new Error("Province is required");
      }

      if (!canAccessProvince(session.user as any, normalizedProvince)) {
        throw new Error(`Cannot manage allocations for ${normalizedProvince}`);
      }

      const parsed = budgetAllocationFormSchema.safeParse({
        province: normalizedProvince,
        year: parseImportNumber(row, ["year"]),
        allotted: parseImportNumber(row, ["allotted"]),
        ciiGia: parseImportNumber(row, ["ciiGia", "cii gia"]),
        leverageFund: parseImportNumber(row, ["leverageFund", "leverage fund"]),
        dostInvested: parseImportNumber(row, ["dostInvested", "dost invested"]),
        actualUtilized: parseImportNumber(row, [
          "actualUtilized",
          "actual utilized",
        ]),
        counterpart: parseImportNumber(row, ["counterpart"]),
        cest2: parseImportNumber(row, ["cest2", "cest 2"]),
        others: parseImportNumber(row, ["others"]),
      });

      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message || "Invalid budget allocation row",
        );
      }

      validateBudgetBusinessRules(parsed.data);

      const provinceAliases =
        parsed.data.province === "CEST_RPMO"
          ? ["CEST_RPMO", "CEST RPMO"]
          : [parsed.data.province];

      const existing = await prisma.budgetAllocation.findFirst({
        where: {
          year: parsed.data.year,
          province: { in: provinceAliases },
        },
      });

      if (existing) {
        await prisma.budgetAllocation.update({
          where: { id: existing.id },
          data: parsed.data,
        });
      } else {
        await prisma.budgetAllocation.create({
          data: parsed.data,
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

  invalidateBudgetCache();
  await logSpreadsheetImport(req, session as any, "budget-allocation", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
