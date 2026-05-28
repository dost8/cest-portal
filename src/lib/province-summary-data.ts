import { Prisma } from "@prisma/client";
import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const PROVINCE_SUMMARY_TTL = 5 * 60 * 1000;

interface ProvinceYearSummary {
  year: number;
  projects: number;
  funding: number;
  utilized: number;
}

type CountValue = bigint | number | string | null | undefined;

export interface ProvinceSummaryData {
  province: string;
  totalProjects: number;
  totalFunding: number;
  dostFunding: number;
  counterpartFunding: number;
  actualUtilized: number;
  unliquidatedCount: number;
  timeLapsedCount: number;
  partialLiquidationCount: number;
  liquidatedCount: number;
  terminatedCount: number;
  forDonationCount: number;
  donatedCount: number;
  ongoingCount: number;
  completedCount: number;
  entryPoints: {
    health: number;
    economic: number;
    drrm: number;
    environmental: number;
    hrd: number;
  };
  yearlyData: ProvinceYearSummary[];
}

interface ProvinceAggregateRow {
  province: string;
  totalProjects: CountValue;
  totalFunding: CountValue;
  dostFunding: CountValue;
  counterpartFunding: CountValue;
  actualUtilized: CountValue;
  unliquidatedCount: CountValue;
  timeLapsedCount: CountValue;
  partialLiquidationCount: CountValue;
  liquidatedCount: CountValue;
  terminatedCount: CountValue;
  forDonationCount: CountValue;
  donatedCount: CountValue;
  ongoingCount: CountValue;
  completedCount: CountValue;
  healthCount: CountValue;
  economicCount: CountValue;
  drrmCount: CountValue;
  environmentalCount: CountValue;
  hrdCount: CountValue;
}

interface YearAggregateRow {
  province: string;
  year: number | null;
  projects: CountValue;
  funding: CountValue;
  utilized: CountValue;
}

function toNumber(value: CountValue) {
  return Number(value || 0);
}

export async function getProvinceSummaryOverview(
  scopedProvince?: string | null,
) {
  return dbCache.get(
    `provinceSummary:${scopedProvince || "all"}`,
    async () => {
      const currentYear = new Date().getFullYear();
      const provinceFilter = scopedProvince
        ? Prisma.sql`AND "province" = ${scopedProvince}`
        : Prisma.empty;
      const [provinceRows, yearlyRows] = await Promise.all([
        prisma.$queryRaw<ProvinceAggregateRow[]>(Prisma.sql`
          SELECT
            COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            COUNT(*)::bigint AS "totalProjects",
            COALESCE(SUM("totalFunding"), 0)::double precision AS "totalFunding",
            COALESCE(SUM("dostFunding"), 0)::double precision AS "dostFunding",
            COALESCE(SUM("counterpartFunding"), 0)::double precision AS "counterpartFunding",
            COALESCE(SUM("amountLiquidated"), 0)::double precision AS "actualUtilized",
            COUNT(*) FILTER (WHERE "liquidationStatus" = 'UNLIQUIDATED')::bigint AS "unliquidatedCount",
            COUNT(*) FILTER (WHERE "status" IN ('TERMINATED', 'SUSPENDED'))::bigint AS "timeLapsedCount",
            COUNT(*) FILTER (WHERE "liquidationStatus" = 'PARTIALLY_LIQUIDATED')::bigint AS "partialLiquidationCount",
            COUNT(*) FILTER (WHERE "liquidationStatus" IN ('FULLY_LIQUIDATED', 'CLEARED'))::bigint AS "liquidatedCount",
            COUNT(*) FILTER (WHERE "status" = 'TERMINATED')::bigint AS "terminatedCount",
            COUNT(*) FILTER (WHERE "donationStatus" = 'FOR_DONATION')::bigint AS "forDonationCount",
            COUNT(*) FILTER (WHERE "donationStatus" = 'DONATED')::bigint AS "donatedCount",
            COUNT(*) FILTER (WHERE "status" = 'ONGOING')::bigint AS "ongoingCount",
            COUNT(*) FILTER (WHERE "status" IN ('COMPLETED', 'CLEARED'))::bigint AS "completedCount",
            SUM(
              CASE WHEN "cestHealth" THEN 1 ELSE 0 END +
              CASE WHEN lower(COALESCE("cestEntryPoints", '')) LIKE '%health%' THEN 1 ELSE 0 END
            )::bigint AS "healthCount",
            SUM(
              CASE WHEN "cestEconomic" THEN 1 ELSE 0 END +
              CASE WHEN lower(COALESCE("cestEntryPoints", '')) LIKE '%economic%' THEN 1 ELSE 0 END
            )::bigint AS "economicCount",
            SUM(
              CASE WHEN "cestDrrm" THEN 1 ELSE 0 END +
              CASE
                WHEN lower(COALESCE("cestEntryPoints", '')) LIKE '%drrm%'
                  OR lower(COALESCE("cestEntryPoints", '')) LIKE '%disaster%'
                THEN 1 ELSE 0
              END
            )::bigint AS "drrmCount",
            SUM(
              CASE WHEN "cestEnvironmental" THEN 1 ELSE 0 END +
              CASE WHEN lower(COALESCE("cestEntryPoints", '')) LIKE '%environment%' THEN 1 ELSE 0 END
            )::bigint AS "environmentalCount",
            SUM(
              CASE WHEN "cestHrd" THEN 1 ELSE 0 END +
              CASE
                WHEN lower(COALESCE("cestEntryPoints", '')) LIKE '%human%'
                  OR lower(COALESCE("cestEntryPoints", '')) LIKE '%hrd%'
                THEN 1 ELSE 0
              END
            )::bigint AS "hrdCount"
          FROM "Project"
          WHERE "deleted" = false ${provinceFilter}
          GROUP BY COALESCE(NULLIF("province", ''), 'UNKNOWN')
          ORDER BY COALESCE(NULLIF("province", ''), 'UNKNOWN') ASC
        `),
        prisma.$queryRaw<YearAggregateRow[]>(Prisma.sql`
          SELECT
            COALESCE(NULLIF("province", ''), 'UNKNOWN') AS "province",
            "year",
            COUNT(*)::bigint AS "projects",
            COALESCE(SUM("totalFunding"), 0)::double precision AS "funding",
            COALESCE(SUM("amountLiquidated"), 0)::double precision AS "utilized"
          FROM "Project"
          WHERE "deleted" = false ${provinceFilter}
          GROUP BY COALESCE(NULLIF("province", ''), 'UNKNOWN'), "year"
          ORDER BY COALESCE(NULLIF("province", ''), 'UNKNOWN') ASC, "year" ASC
        `),
      ]);

      const yearlyByProvince = new Map<string, ProvinceYearSummary[]>();
      const yearSet = new Set<number>();

      for (const row of yearlyRows) {
        const year = row.year || currentYear;
        yearSet.add(year);
        const provinceYearRows = yearlyByProvince.get(row.province) ?? [];
        provinceYearRows.push({
          year,
          projects: toNumber(row.projects),
          funding: toNumber(row.funding),
          utilized: toNumber(row.utilized),
        });
        yearlyByProvince.set(row.province, provinceYearRows);
      }

      return {
        summaryData: provinceRows.map((row) => ({
          province: row.province,
          totalProjects: toNumber(row.totalProjects),
          totalFunding: toNumber(row.totalFunding),
          dostFunding: toNumber(row.dostFunding),
          counterpartFunding: toNumber(row.counterpartFunding),
          actualUtilized: toNumber(row.actualUtilized),
          unliquidatedCount: toNumber(row.unliquidatedCount),
          timeLapsedCount: toNumber(row.timeLapsedCount),
          partialLiquidationCount: toNumber(row.partialLiquidationCount),
          liquidatedCount: toNumber(row.liquidatedCount),
          terminatedCount: toNumber(row.terminatedCount),
          forDonationCount: toNumber(row.forDonationCount),
          donatedCount: toNumber(row.donatedCount),
          ongoingCount: toNumber(row.ongoingCount),
          completedCount: toNumber(row.completedCount),
          entryPoints: {
            health: toNumber(row.healthCount),
            economic: toNumber(row.economicCount),
            drrm: toNumber(row.drrmCount),
            environmental: toNumber(row.environmentalCount),
            hrd: toNumber(row.hrdCount),
          },
          yearlyData: (yearlyByProvince.get(row.province) ?? []).sort(
            (a, b) => a.year - b.year,
          ),
        })),
        availableYears: Array.from(yearSet).sort((a, b) => a - b),
      };
    },
    PROVINCE_SUMMARY_TTL,
  );
}
