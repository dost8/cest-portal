import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { buildReportQuarterOptions } from "@/lib/report-quarters";

const QUARTERLY_BOOTSTRAP_TTL = 5 * 60 * 1000;

export async function getCestReferenceData() {
  return dbCache.get(
    "quarterlyBootstrap:cest:reference",
    async () => {
      const [kpis, pstos] = await Promise.all([
        prisma.qrCestKpi.findMany({
          orderBy: { sortOrder: "asc" },
        }),
        prisma.psto.findMany({
          orderBy: { id: "asc" },
        }),
      ]);

      return { kpis, pstos };
    },
    QUARTERLY_BOOTSTRAP_TTL,
  );
}

export async function getCestEntryBootstrapData() {
  return dbCache.get(
    "quarterlyBootstrap:cest:page",
    async () => {
      const [quarters, referenceData] = await Promise.all([
        buildReportQuarterOptions(),
        getCestReferenceData(),
      ]);

      return {
        quarters,
        ...referenceData,
      };
    },
    QUARTERLY_BOOTSTRAP_TTL,
  );
}
