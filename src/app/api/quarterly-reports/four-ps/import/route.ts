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
import { getOrCreateReportQuarter } from "@/lib/report-quarters";
import {
  parseImportNumber,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import {
  normalizeNullableReportText,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

type FourPsImportType = "entries" | "engagements";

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
  const quarter = normalizeQuarter(formData.get("quarter"));
  const year = normalizeReportYear(formData.get("year"));
  const importTypeValue = String(formData.get("importType") || "entries");

  if (!quarter || !year) {
    return noStoreJson(
      { error: "quarter and year are required" },
      { status: 400 },
    );
  }
  if (!["entries", "engagements"].includes(importTypeValue)) {
    return noStoreJson({ error: "Invalid import type" }, { status: 400 });
  }
  const importType = importTypeValue as FourPsImportType;

  const rq = await getOrCreateReportQuarter(year, quarter);
  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceReportImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      if (importType === "entries") {
        const agency = normalizeRequiredReportText(
          parseImportString(row, ["agency"]),
          200,
        );
        const program = normalizeRequiredReportText(
          parseImportString(row, ["program"]),
          300,
        );
        const interventionType = normalizeRequiredReportText(
          parseImportString(row, ["interventionType", "intervention type"]),
          200,
        );
        const location = normalizeRequiredReportText(
          parseImportString(row, ["location"]),
          300,
        );
        const dateConducted = normalizeRequiredReportText(
          parseImportString(row, ["dateConducted", "date conducted"]),
          120,
        );
        if (
          !agency ||
          !program ||
          !interventionType ||
          !location ||
          !dateConducted
        ) {
          throw new Error(
            "Agency, program, intervention type, location, and date conducted are required",
          );
        }

        const existing = await prisma.qrFourPsEntry.findFirst({
          where: {
            quarterId: rq.id,
            agency,
            program,
            interventionType,
            location,
            dateConducted,
          },
          select: { id: true },
        });

        const payload = {
          agency,
          program,
          interventionType,
          location,
          dateConducted,
          beneficiariesServed: normalizePositiveInt(
            parseImportNumber(row, [
              "beneficiariesServed",
              "beneficiaries served",
            ]),
          ),
          graduatingExitedServed:
            parseImportNumber(row, [
              "graduatingExitedServed",
              "graduating exited served",
            ]) == null
              ? null
              : normalizePositiveInt(
                  parseImportNumber(row, [
                    "graduatingExitedServed",
                    "graduating exited served",
                  ]),
                ),
        };

        if (existing) {
          await prisma.qrFourPsEntry.update({
            where: { id: existing.id },
            data: payload,
          });
        } else {
          await prisma.qrFourPsEntry.create({
            data: { quarterId: rq.id, ...payload },
          });
        }
      } else {
        const activityName = normalizeRequiredReportText(
          parseImportString(row, ["activityName", "activity name"]),
          300,
        );
        if (!activityName) throw new Error("Activity name is required");

        const objectiveDateVenue = normalizeNullableReportText(
          parseImportString(row, [
            "objectiveDateVenue",
            "objective date venue",
          ]),
          500,
        );
        const issuesConcerns = normalizeNullableReportText(
          parseImportString(row, ["issuesConcerns", "issues concerns"]),
          1000,
        );
        const actionsTaken = normalizeNullableReportText(
          parseImportString(row, ["actionsTaken", "actions taken"]),
          1000,
        );

        const existing = await prisma.qrFourPsEngagement.findFirst({
          where: {
            quarterId: rq.id,
            activityName,
            objectiveDateVenue,
          },
          select: { id: true },
        });

        const payload = {
          activityName,
          objectiveDateVenue,
          issuesConcerns,
          actionsTaken,
        };

        if (existing) {
          await prisma.qrFourPsEngagement.update({
            where: { id: existing.id },
            data: payload,
          });
        } else {
          await prisma.qrFourPsEngagement.create({
            data: { quarterId: rq.id, ...payload },
          });
        }
      }

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateQuarterlyReportCache("fourPs");
  await logReportChange(req, access.session as any, "REPORT_IMPORT", {
    reportType: "fourPs",
    importType,
    quarter,
    year,
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreJson(results);
}
