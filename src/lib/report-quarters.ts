import { invalidateQuarterlyReportCache, dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { QUARTERS, QUARTER_LABELS, type Quarter } from "@/lib/quarters";
import { buildYearOptions } from "@/lib/year-options";

const REPORT_QUARTER_OPTIONS_TTL = 5 * 60 * 1000;

export interface ReportQuarterOption {
  id?: number;
  year: number;
  quarter: Quarter;
  label: string;
}

export async function buildReportQuarterOptions(): Promise<
  ReportQuarterOption[]
> {
  return dbCache.get(
    "reportQuarters:options",
    async () => {
      const existingQuarters = await prisma.reportQuarter.findMany({
        orderBy: [{ year: "desc" }, { quarter: "desc" }],
      });

      const existingQuarterMap = new Map(
        existingQuarters.map(
          (quarter) => [`${quarter.year}-${quarter.quarter}`, quarter] as const,
        ),
      );
      const years = buildYearOptions(
        existingQuarters.map((quarter) => quarter.year),
      );

      return years.flatMap((year) =>
        [...QUARTERS].reverse().map((quarter) => {
          const existing = existingQuarterMap.get(`${year}-${quarter}`);
          return {
            id: existing?.id,
            year,
            quarter,
            label: existing?.label ?? QUARTER_LABELS[quarter],
          };
        }),
      );
    },
    REPORT_QUARTER_OPTIONS_TTL,
  );
}

export async function getOrCreateReportQuarter(
  year: number,
  quarter: Quarter | string,
) {
  const normalizedQuarter = quarter as Quarter;

  const existing = await prisma.reportQuarter.findUnique({
    where: {
      year_quarter: {
        year,
        quarter: normalizedQuarter,
      },
    },
  });

  if (existing) {
    return existing;
  }

  const createdQuarter = await prisma.reportQuarter.create({
    data: {
      year,
      quarter: normalizedQuarter,
      label: QUARTER_LABELS[normalizedQuarter],
    },
  });

  invalidateQuarterlyReportCache();
  return createdQuarter;
}
