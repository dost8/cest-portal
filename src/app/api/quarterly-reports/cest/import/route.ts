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
  getImportValue,
  parseImportNumber,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import {
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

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

  if (!quarter || !year) {
    return noStoreJson(
      { error: "quarter and year are required" },
      { status: 400 },
    );
  }

  const rq = await getOrCreateReportQuarter(year, quarter);
  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceReportImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const kpis = await prisma.qrCestKpi.findMany({
    select: { id: true, name: true, isSexDisaggregated: true },
  });
  const pstos = await prisma.psto.findMany({
    select: { id: true, name: true, shortName: true },
  });

  const kpiMap = new Map<string, { id: number; isSexDisaggregated: boolean }>();
  const pstoMap = new Map<string, { id: number }>();
  for (const kpi of kpis) {
    kpiMap.set(kpi.name.trim().toLowerCase(), {
      id: kpi.id,
      isSexDisaggregated: kpi.isSexDisaggregated,
    });
  }
  for (const psto of pstos) {
    pstoMap.set(psto.name.trim().toLowerCase(), { id: psto.id });
    pstoMap.set(psto.shortName.trim().toLowerCase(), { id: psto.id });
  }

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      const kpiRaw = getImportValue(row, ["kpi", "kpiName", "kpi name"])
        .trim()
        .toLowerCase();
      const pstoRaw = getImportValue(row, ["psto", "pstoName", "psto name"])
        .trim()
        .toLowerCase();
      const kpi = kpiMap.get(kpiRaw);
      const psto = pstoMap.get(pstoRaw);

      if (!kpi) throw new Error("Valid KPI is required");
      if (!psto) throw new Error("Valid PSTO is required");

      const male = normalizePositiveInt(parseImportNumber(row, ["male"]));
      const female = normalizePositiveInt(parseImportNumber(row, ["female"]));
      const total = normalizePositiveInt(
        parseImportNumber(row, ["value", "total"]),
      );

      await prisma.qrCestEntry.upsert({
        where: {
          quarterId_kpiId_pstoId: {
            quarterId: rq.id,
            kpiId: kpi.id,
            pstoId: psto.id,
          },
        },
        update: {
          value: kpi.isSexDisaggregated ? male + female : total,
          male: kpi.isSexDisaggregated ? male : null,
          female: kpi.isSexDisaggregated ? female : null,
        },
        create: {
          quarterId: rq.id,
          kpiId: kpi.id,
          pstoId: psto.id,
          value: kpi.isSexDisaggregated ? male + female : total,
          male: kpi.isSexDisaggregated ? male : null,
          female: kpi.isSexDisaggregated ? female : null,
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

  invalidateQuarterlyReportCache("cest");
  await logReportChange(req, access.session as any, "REPORT_IMPORT", {
    reportType: "cest",
    quarter,
    year,
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreJson(results);
}
