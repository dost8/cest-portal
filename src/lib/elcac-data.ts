import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { getElcacReportOptions } from "@/lib/quarterly-report-config";
import { buildYearOptions } from "@/lib/year-options";

const ELCAC_CACHE_TTL = 5 * 60 * 1000;

export interface ElcacProjectSummary {
  id: number;
  papName: string;
}

export interface ElcacLgeRow {
  projectId: number;
  monthlyData: Record<string, { activities: number; attendees: number }>;
  remarks: string;
  issuesConcerns: string;
  narrative: string;
}

export interface ElcacPrlecRow {
  projectId: number;
  monthlyBeneficiaries: Record<string, number>;
  total: number;
}

export interface ElcacYearData {
  year: number;
  projects: ElcacProjectSummary[];
  lge: ElcacLgeRow[];
  prlec: ElcacPrlecRow[];
}

export async function getElcacYearOptions() {
  return dbCache.get(
    "quarterlyBootstrap:elcac:years",
    async () => {
      const [lgeYears, prlecYears] = await Promise.all([
        prisma.qrElcacLgeEntry.findMany({
          select: { year: true },
          distinct: ["year"],
        }),
        prisma.qrElcacPrlecEntry.findMany({
          select: { year: true },
          distinct: ["year"],
        }),
      ]);

      return buildYearOptions([
        ...lgeYears.map((entry) => entry.year),
        ...prlecYears.map((entry) => entry.year),
      ]);
    },
    ELCAC_CACHE_TTL,
  );
}

export async function getElcacYearData(year: number): Promise<ElcacYearData> {
  const normalizedYear = Math.trunc(year);

  return dbCache.get(
    `qr:elcac:year:${normalizedYear}`,
    async () => {
      const [projects, lgeEntries, prlecEntries, reportOptions] =
        await Promise.all([
          prisma.qrElcacProject.findMany({
            orderBy: { id: "asc" },
          }),
          prisma.qrElcacLgeEntry.findMany({
            where: { year: normalizedYear },
            orderBy: [{ projectId: "asc" }, { month: "asc" }],
          }),
          prisma.qrElcacPrlecEntry.findMany({
            where: { year: normalizedYear },
            orderBy: [{ projectId: "asc" }, { month: "asc" }],
          }),
          getElcacReportOptions(),
        ]);

      const lgeByProjectMonth = new Map<
        string,
        { activities: number; attendees: number }
      >();
      const lgeTextByProject = new Map<
        number,
        { remarks: string; issuesConcerns: string; narrative: string }
      >();

      for (const entry of lgeEntries) {
        lgeByProjectMonth.set(`${entry.projectId}:${entry.month}`, {
          activities: entry.activities,
          attendees: entry.attendees,
        });

        const currentText = lgeTextByProject.get(entry.projectId) ?? {
          remarks: "",
          issuesConcerns: "",
          narrative: "",
        };

        if (entry.remarks) currentText.remarks = entry.remarks;
        if (entry.issuesConcerns)
          currentText.issuesConcerns = entry.issuesConcerns;
        if (entry.narrative) currentText.narrative = entry.narrative;

        lgeTextByProject.set(entry.projectId, currentText);
      }

      const prlecByProjectMonth = new Map<string, number>();
      for (const entry of prlecEntries) {
        prlecByProjectMonth.set(
          `${entry.projectId}:${entry.month}`,
          entry.beneficiaries,
        );
      }

      const projectList = projects.map((project) => ({
        id: project.id,
        papName: project.papName,
      }));

      const lge = projectList.map((project) => {
        const monthlyData: Record<
          string,
          { activities: number; attendees: number }
        > = {};
        for (const month of reportOptions.lgeMonths) {
          monthlyData[String(month)] = lgeByProjectMonth.get(
            `${project.id}:${month}`,
          ) ?? { activities: 0, attendees: 0 };
        }

        const projectText = lgeTextByProject.get(project.id) ?? {
          remarks: "",
          issuesConcerns: "",
          narrative: "",
        };

        return {
          projectId: project.id,
          monthlyData,
          ...projectText,
        };
      });

      const prlec = projectList.map((project) => {
        const monthlyBeneficiaries: Record<string, number> = {};
        let total = 0;

        for (const month of reportOptions.prlecMonths) {
          const value = prlecByProjectMonth.get(`${project.id}:${month}`) ?? 0;
          monthlyBeneficiaries[String(month)] = value;
          total += value;
        }

        return {
          projectId: project.id,
          monthlyBeneficiaries,
          total,
        };
      });

      return {
        year: normalizedYear,
        projects: projectList,
        lge,
        prlec,
      };
    },
    ELCAC_CACHE_TTL,
  );
}
