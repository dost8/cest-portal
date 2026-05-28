import { randomUUID } from "crypto";
import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { getCestReferenceData } from "@/lib/quarterly-report-bootstrap";

const CEST_REPORT_TTL = 5 * 60 * 1000;

export interface CestQuarterReference {
  id: number;
  quarter: string;
  year: number;
  label: string;
}

export interface CestQuarterEntry {
  kpiId: number;
  pstoId: number;
  value: number;
  male: number | null;
  female: number | null;
}

export interface CestJobsGeneratedRow {
  id?: string;
  province: string;
  projectTitle: string;
  q1Male: number;
  q1Female: number;
  q2Male: number;
  q2Female: number;
  q3Male: number;
  q3Female: number;
  q4Male: number;
  q4Female: number;
  sortOrder: number;
}

interface CestQuarterSummaryEntry {
  quarterId: number;
  kpiId: number;
  total: number;
}

export interface CestApiSectionAItem {
  kpi: string;
  kpiId: number;
  total: number;
  psto: Record<string, { male: number; female: number }>;
}

export interface CestApiSectionBItem {
  kpi: string;
  kpiId: number;
  total: number;
  psto: Record<string, number>;
}

export interface CestQuarterApiData {
  quarter: string;
  year: number;
  quarterId: number;
  label: string;
  section_a: CestApiSectionAItem[];
  section_b: CestApiSectionBItem[];
  jobs_generated: CestJobsGeneratedRow[];
}

export interface CestReportPdfData {
  quarter: CestQuarterReference;
  pstos: Array<{ id: number; name: string }>;
  kpis: Array<{
    id: number;
    name: string;
    isSexDisaggregated: boolean;
    isIntervention: boolean;
  }>;
  quarterEntries: CestQuarterEntry[];
  yearQuarters: Array<{ id: number; quarter: string; label: string }>;
  yearSummaryEntries: CestQuarterSummaryEntry[];
  jobsGenerated: CestJobsGeneratedRow[];
}

const DEFAULT_JOBS_PROVINCE = "BILIRAN";

function buildQuarterEntryMap(entries: CestQuarterEntry[]) {
  return new Map(
    entries.map((entry) => [`${entry.kpiId}-${entry.pstoId}`, entry]),
  );
}

export async function getCestQuarterApiData(
  quarter: CestQuarterReference,
): Promise<CestQuarterApiData> {
  return dbCache.get(
    `qr:cest:api:${quarter.id}`,
    async () => {
      const [{ pstos, kpis }, entries, jobsGenerated] = await Promise.all([
        getCestReferenceData(),
        prisma.qrCestEntry.findMany({
          where: { quarterId: quarter.id },
          select: {
            kpiId: true,
            pstoId: true,
            value: true,
            male: true,
            female: true,
          },
        }),
        getCestJobsGenerated(quarter.year),
      ]);

      const entryMap = buildQuarterEntryMap(entries);

      const sectionA = kpis
        .filter((kpi) => kpi.isSexDisaggregated)
        .map((kpi) => {
          const pstoData: Record<string, { male: number; female: number }> = {};
          let total = 0;

          for (const psto of pstos) {
            const entry = entryMap.get(`${kpi.id}-${psto.id}`);
            const male = entry?.male ?? 0;
            const female = entry?.female ?? 0;
            pstoData[psto.name] = { male, female };
            total += male + female;
          }

          return { kpi: kpi.name, kpiId: kpi.id, total, psto: pstoData };
        });

      const sectionB = kpis
        .filter((kpi) => !kpi.isSexDisaggregated)
        .map((kpi) => {
          const pstoData: Record<string, number> = {};
          let total = 0;

          for (const psto of pstos) {
            const entry = entryMap.get(`${kpi.id}-${psto.id}`);
            const value = entry?.value ?? 0;
            pstoData[psto.name] = value;
            total += value;
          }

          return { kpi: kpi.name, kpiId: kpi.id, total, psto: pstoData };
        });

      return {
        quarter: quarter.quarter,
        year: quarter.year,
        quarterId: quarter.id,
        label: quarter.label,
        section_a: sectionA,
        section_b: sectionB,
        jobs_generated: jobsGenerated,
      };
    },
    CEST_REPORT_TTL,
  );
}

export async function getCestJobsGenerated(
  year: number,
): Promise<CestJobsGeneratedRow[]> {
  return dbCache.get(
    `qr:cest:jobs:${year}`,
    async () => {
      const rows = await prisma.$queryRaw<
        Array<{
          id: string;
          province: string;
          projectTitle: string;
          q1Male: number;
          q1Female: number;
          q2Male: number;
          q2Female: number;
          q3Male: number;
          q3Female: number;
          q4Male: number;
          q4Female: number;
          sortOrder: number;
        }>
      >`
        SELECT
          id,
          province,
          "projectTitle",
          "q1Male",
          "q1Female",
          "q2Male",
          "q2Female",
          "q3Male",
          "q3Female",
          "q4Male",
          "q4Female",
          "sortOrder"
        FROM "QrCestJobsGenerated"
        WHERE year = ${year}
        ORDER BY province ASC, "sortOrder" ASC, "createdAt" ASC
      `;

      return rows.map((row, index) => ({
        id: row.id,
        province: row.province || DEFAULT_JOBS_PROVINCE,
        projectTitle: row.projectTitle,
        q1Male: Number(row.q1Male || 0),
        q1Female: Number(row.q1Female || 0),
        q2Male: Number(row.q2Male || 0),
        q2Female: Number(row.q2Female || 0),
        q3Male: Number(row.q3Male || 0),
        q3Female: Number(row.q3Female || 0),
        q4Male: Number(row.q4Male || 0),
        q4Female: Number(row.q4Female || 0),
        sortOrder: Number(row.sortOrder ?? index),
      }));
    },
    CEST_REPORT_TTL,
  );
}

export async function saveCestJobsGenerated(
  year: number,
  rows: CestJobsGeneratedRow[],
) {
  const normalizedRows = rows
    .map((row, index) => ({
      province: row.province?.trim() || DEFAULT_JOBS_PROVINCE,
      projectTitle: row.projectTitle.trim(),
      q1Male: Number(row.q1Male || 0),
      q1Female: Number(row.q1Female || 0),
      q2Male: Number(row.q2Male || 0),
      q2Female: Number(row.q2Female || 0),
      q3Male: Number(row.q3Male || 0),
      q3Female: Number(row.q3Female || 0),
      q4Male: Number(row.q4Male || 0),
      q4Female: Number(row.q4Female || 0),
      sortOrder: Number.isFinite(row.sortOrder) ? row.sortOrder : index,
    }))
    .filter((row) => row.projectTitle.length > 0);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`DELETE FROM "QrCestJobsGenerated" WHERE year = ${year}`;
    for (const row of normalizedRows) {
      await tx.$executeRaw`
        INSERT INTO "QrCestJobsGenerated" (
          id,
          year,
          province,
          "projectTitle",
          "q1Male",
          "q1Female",
          "q2Male",
          "q2Female",
          "q3Male",
          "q3Female",
          "q4Male",
          "q4Female",
          "sortOrder",
          "createdAt",
          "updatedAt"
        )
        VALUES (
          ${randomUUID()},
          ${year},
          ${row.province},
          ${row.projectTitle},
          ${row.q1Male},
          ${row.q1Female},
          ${row.q2Male},
          ${row.q2Female},
          ${row.q3Male},
          ${row.q3Female},
          ${row.q4Male},
          ${row.q4Female},
          ${row.sortOrder},
          now(),
          now()
        )
      `;
    }
  });

  dbCache.invalidate(`qr:cest:jobs:${year}`);
  dbCache.invalidate("qr:cest");
  return normalizedRows.length;
}

export async function getCestReportPdfData(
  quarter: CestQuarterReference,
): Promise<CestReportPdfData> {
  return dbCache.get(
    `qr:cest:report:${quarter.id}`,
    async () => {
      const [{ pstos, kpis }, yearQuarters, quarterEntries, jobsGenerated] =
        await Promise.all([
          getCestReferenceData(),
          prisma.reportQuarter.findMany({
            where: { year: quarter.year },
            select: { id: true, quarter: true, label: true },
            orderBy: { id: "asc" },
          }),
          prisma.qrCestEntry.findMany({
            where: { quarterId: quarter.id },
            select: {
              kpiId: true,
              pstoId: true,
              value: true,
              male: true,
              female: true,
            },
          }),
          getCestJobsGenerated(quarter.year),
        ]);

      const quarterIds = yearQuarters.map((item) => item.id);
      const groupedSummary = quarterIds.length
        ? await prisma.qrCestEntry.groupBy({
            by: ["quarterId", "kpiId"],
            where: {
              quarterId: { in: quarterIds },
            },
            _sum: {
              value: true,
              male: true,
              female: true,
            },
          })
        : [];

      const kpiMap = new Map(kpis.map((kpi) => [kpi.id, kpi]));
      const yearSummaryEntries = groupedSummary.map((entry) => {
        const kpi = kpiMap.get(entry.kpiId);
        const total = kpi?.isSexDisaggregated
          ? (entry._sum.male ?? 0) + (entry._sum.female ?? 0)
          : (entry._sum.value ?? 0);

        return {
          quarterId: entry.quarterId,
          kpiId: entry.kpiId,
          total,
        };
      });

      return {
        quarter,
        pstos: pstos.map((psto) => ({ id: psto.id, name: psto.name })),
        kpis: kpis.map((kpi) => ({
          id: kpi.id,
          name: kpi.name,
          isSexDisaggregated: kpi.isSexDisaggregated,
          isIntervention: kpi.isIntervention,
        })),
        quarterEntries,
        yearQuarters,
        yearSummaryEntries,
        jobsGenerated,
      };
    },
    CEST_REPORT_TTL,
  );
}
