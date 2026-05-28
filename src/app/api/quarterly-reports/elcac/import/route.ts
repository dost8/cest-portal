import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import {
  enforceReportImportRowLimit,
  logReportChange,
  noStoreJson,
  validateReportImportFile,
} from "@/lib/report-security";
import {
  parseImportNumber,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import {
  normalizeMonth,
  normalizeNullableReportText,
  normalizePositiveInt,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

type ElcacImportType = "projects" | "lge" | "prlec";

export async function POST(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const formData = await req.formData();
  const fileValidation = await validateReportImportFile(formData.get("file"));
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;
  const importTypeValue = String(formData.get("importType") || "projects");
  const year = normalizeReportYear(formData.get("year"));

  if (!["projects", "lge", "prlec"].includes(importTypeValue)) {
    return noStoreJson({ error: "Invalid import type" }, { status: 400 });
  }
  const importType = importTypeValue as ElcacImportType;
  if (importType !== "projects" && !year) {
    return noStoreJson(
      { error: "year is required for this import type" },
      { status: 400 },
    );
  }

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceReportImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const projectList = await prisma.qrElcacProject.findMany({
    select: { id: true, papName: true },
  });
  const projectMap = new Map(
    projectList.map((project) => [
      project.papName.trim().toLowerCase(),
      project,
    ]),
  );
  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      if (importType === "projects") {
        const papName = normalizeRequiredReportText(
          parseImportString(row, [
            "papName",
            "pap name",
            "projectName",
            "project name",
          ]),
          300,
        );
        if (!papName) throw new Error("Project name is required");

        const existing = projectMap.get(papName.trim().toLowerCase());
        if (!existing) {
          const created = await prisma.qrElcacProject.create({
            data: { papName },
          });
          projectMap.set(papName.trim().toLowerCase(), created);
        }
      } else if (importType === "lge") {
        const projectName = normalizeNullableReportText(
          parseImportString(row, [
            "papName",
            "pap name",
            "projectName",
            "project name",
          ]),
          300,
        );
        const month = normalizeMonth(parseImportNumber(row, ["month"]));
        const project = projectName
          ? projectMap.get(projectName.trim().toLowerCase())
          : null;
        if (!project) throw new Error("Valid project name is required");
        if (!month) throw new Error("Month is required");

        await prisma.qrElcacLgeEntry.upsert({
          where: {
            projectId_year_month: {
              projectId: project.id,
              year: year!,
              month,
            },
          },
          update: {
            activities: normalizePositiveInt(
              parseImportNumber(row, ["activities"]),
            ),
            attendees: normalizePositiveInt(
              parseImportNumber(row, ["attendees"]),
            ),
            remarks: normalizeNullableReportText(
              parseImportString(row, ["remarks"]),
              500,
            ),
            issuesConcerns: normalizeNullableReportText(
              parseImportString(row, ["issuesConcerns", "issues concerns"]),
              1000,
            ),
            narrative: normalizeNullableReportText(
              parseImportString(row, ["narrative"]),
              2000,
            ),
          },
          create: {
            projectId: project.id,
            year: year!,
            month,
            activities: normalizePositiveInt(
              parseImportNumber(row, ["activities"]),
            ),
            attendees: normalizePositiveInt(
              parseImportNumber(row, ["attendees"]),
            ),
            remarks: normalizeNullableReportText(
              parseImportString(row, ["remarks"]),
              500,
            ),
            issuesConcerns: normalizeNullableReportText(
              parseImportString(row, ["issuesConcerns", "issues concerns"]),
              1000,
            ),
            narrative: normalizeNullableReportText(
              parseImportString(row, ["narrative"]),
              2000,
            ),
          },
        });
      } else {
        const projectName = normalizeNullableReportText(
          parseImportString(row, [
            "papName",
            "pap name",
            "projectName",
            "project name",
          ]),
          300,
        );
        const month = normalizeMonth(parseImportNumber(row, ["month"]));
        const project = projectName
          ? projectMap.get(projectName.trim().toLowerCase())
          : null;
        if (!project) throw new Error("Valid project name is required");
        if (!month) throw new Error("Month is required");

        await prisma.qrElcacPrlecEntry.upsert({
          where: {
            projectId_year_month: {
              projectId: project.id,
              year: year!,
              month,
            },
          },
          update: {
            beneficiaries: normalizePositiveInt(
              parseImportNumber(row, ["beneficiaries"]),
            ),
          },
          create: {
            projectId: project.id,
            year: year!,
            month,
            beneficiaries: normalizePositiveInt(
              parseImportNumber(row, ["beneficiaries"]),
            ),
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

  invalidateQuarterlyReportCache("elcac");
  await logReportChange(req, access.session as any, "REPORT_IMPORT", {
    reportType: "elcac",
    importType,
    year,
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreJson(results);
}
