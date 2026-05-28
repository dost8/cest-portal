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
  normalizeNumericId,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

type EpahpImportType = "programs" | "entries";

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
  const importTypeValue = String(formData.get("importType") || "entries");

  if (!["programs", "entries"].includes(importTypeValue)) {
    return noStoreJson({ error: "Invalid import type" }, { status: 400 });
  }
  const importType = importTypeValue as EpahpImportType;

  const quarter = normalizeQuarter(formData.get("quarter"));
  const year = normalizeReportYear(formData.get("year"));
  if (importType === "entries" && (!quarter || !year)) {
    return noStoreJson(
      { error: "quarter and year are required for entry import" },
      { status: 400 },
    );
  }

  const rq =
    importType === "entries"
      ? await getOrCreateReportQuarter(year!, quarter!)
      : null;
  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceReportImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const programList = await prisma.qrEpahpProgram.findMany({
    select: { id: true, demandClusterProgram: true },
  });
  const programMap = new Map(
    programList.map((program) => [
      program.demandClusterProgram.trim().toLowerCase(),
      program,
    ]),
  );
  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      if (importType === "programs") {
        const demandClusterProgram = normalizeRequiredReportText(
          parseImportString(row, [
            "demandClusterProgram",
            "demand cluster program",
          ]),
          300,
        );
        const targetDescription = normalizeRequiredReportText(
          parseImportString(row, ["targetDescription", "target description"]),
          500,
        );
        if (!demandClusterProgram || !targetDescription) {
          throw new Error("Program name and target description are required");
        }

        const existing = programMap.get(
          demandClusterProgram.trim().toLowerCase(),
        );
        if (existing) {
          await prisma.qrEpahpProgram.update({
            where: { id: existing.id },
            data: { targetDescription },
          });
        } else {
          const created = await prisma.qrEpahpProgram.create({
            data: { demandClusterProgram, targetDescription },
          });
          programMap.set(demandClusterProgram.trim().toLowerCase(), created);
        }
      } else {
        const programId = normalizeNumericId(
          parseImportNumber(row, ["programId", "program id"]),
        );
        const programName = normalizeNullableReportText(
          parseImportString(row, [
            "programName",
            "program name",
            "demandClusterProgram",
            "demand cluster program",
          ]),
          300,
        );
        const resolvedProgram =
          (programId
            ? await prisma.qrEpahpProgram.findUnique({
                where: { id: programId },
                select: { id: true },
              })
            : null) ||
          (programName
            ? programMap.get(programName.trim().toLowerCase())
            : null);

        if (!resolvedProgram)
          throw new Error("Valid programId or program name is required");

        const cboNumber = normalizeNumericId(
          parseImportNumber(row, ["cboNumber", "cbo number"]),
        );
        const cboName = normalizeNullableReportText(
          parseImportString(row, ["cboName", "cbo name"]),
          200,
        );
        const members = normalizePositiveInt(
          parseImportNumber(row, ["members"]),
        );
        const areaAddress = normalizeNullableReportText(
          parseImportString(row, ["areaAddress", "area address"]),
          500,
        );
        const trainingTitle = normalizeNullableReportText(
          parseImportString(row, ["trainingTitle", "training title"]),
          300,
        );
        const amount =
          normalizeNullableReportText(
            parseImportString(row, ["amount"]),
            120,
          ) || "NA";
        const status = normalizeNullableReportText(
          parseImportString(row, ["status"]),
          120,
        );
        const challenge = normalizeNullableReportText(
          parseImportString(row, ["challenge"]),
          1000,
        );
        const waysForward = normalizeNullableReportText(
          parseImportString(row, ["waysForward", "ways forward"]),
          1000,
        );

        const existing =
          (cboNumber
            ? await prisma.qrEpahpEntry.findFirst({
                where: {
                  quarterId: rq!.id,
                  programId: resolvedProgram.id,
                  cboNumber,
                },
                select: { id: true },
              })
            : null) ||
          (cboName
            ? await prisma.qrEpahpEntry.findFirst({
                where: {
                  quarterId: rq!.id,
                  programId: resolvedProgram.id,
                  cboName,
                },
                select: { id: true },
              })
            : null);

        let nextCboNumber = cboNumber ?? 0;
        if (!existing && !cboNumber) {
          const maxEntry = await prisma.qrEpahpEntry.findFirst({
            where: { quarterId: rq!.id, programId: resolvedProgram.id },
            orderBy: { cboNumber: "desc" },
            select: { cboNumber: true },
          });
          nextCboNumber = (maxEntry?.cboNumber ?? 0) + 1;
        }

        const payload = {
          cboNumber: existing ? undefined : nextCboNumber,
          cboName,
          members,
          areaAddress,
          trainingTitle,
          amount,
          status,
          challenge,
          waysForward,
        };

        if (existing) {
          await prisma.qrEpahpEntry.update({
            where: { id: existing.id },
            data: {
              cboName,
              members,
              areaAddress,
              trainingTitle,
              amount,
              status,
              challenge,
              waysForward,
            },
          });
        } else {
          await prisma.qrEpahpEntry.create({
            data: {
              quarterId: rq!.id,
              programId: resolvedProgram.id,
              cboNumber: payload.cboNumber || 1,
              cboName,
              members,
              areaAddress,
              trainingTitle,
              amount,
              status,
              challenge,
              waysForward,
            },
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

  invalidateQuarterlyReportCache("epahp");
  await logReportChange(req, access.session as any, "REPORT_IMPORT", {
    reportType: "epahp",
    importType,
    quarter: quarter || null,
    year,
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreJson(results);
}
