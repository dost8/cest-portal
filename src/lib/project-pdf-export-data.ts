import { dbCache } from "@/lib/db-cache";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { User } from "@/lib/types";
import { stripHtml } from "@/lib/plain-text";

const PROJECT_PDF_EXPORT_TTL = 5 * 60 * 1000;

export interface ProjectPdfExportRow {
  province: string;
  cestCode: string;
  title: string;
  year: number;
  status: string;
  dostFunding: number | null;
  totalFunding: number | null;
  noOfCommunities: number | null;
  noOfIndividualBeneficiaries: number | null;
}

export interface ProjectPdfExportData {
  projects: ProjectPdfExportRow[];
  provinceGroups: Record<string, ProjectPdfExportRow[]>;
  totalDost: number;
  totalBeneficiaries: number;
}

export async function getProjectPdfExportData(
  user: Pick<User, "id" | "role" | "province" | "email">,
  requestedProvinces?: string[],
): Promise<ProjectPdfExportData> {
  const visibilityFilter = getProjectVisibilityFilter(user as User);
  const scopedProvince =
    typeof visibilityFilter.province === "string"
      ? visibilityFilter.province
      : undefined;

  const effectiveProvinceFilter = scopedProvince
    ? scopedProvince
    : requestedProvinces?.length
      ? requestedProvinces.length === 1
        ? requestedProvinces[0]
        : { in: requestedProvinces }
      : undefined;

  const cacheKey = `projectPdfExport:${JSON.stringify({
    visibilityFilter,
    requestedProvinces: scopedProvince
      ? [scopedProvince]
      : (requestedProvinces ?? []),
  })}`;

  return dbCache.get(
    cacheKey,
    async () => {
      const where: Record<string, unknown> = {
        deleted: false,
        ...visibilityFilter,
      };

      if (effectiveProvinceFilter) {
        where.province = effectiveProvinceFilter;
      }

      const projects = await prisma.project.findMany({
        where: where as any,
        select: {
          province: true,
          cestCode: true,
          title: true,
          year: true,
          status: true,
          dostFunding: true,
          totalFunding: true,
          noOfCommunities: true,
          noOfIndividualBeneficiaries: true,
        },
        orderBy: [{ province: "asc" }, { cestCode: "asc" }],
      });

      const provinceGroups: Record<string, ProjectPdfExportRow[]> = {};
      let totalDost = 0;
      let totalBeneficiaries = 0;

      for (const project of projects) {
        const row: ProjectPdfExportRow = {
          province: project.province,
          cestCode: project.cestCode,
          title: stripHtml(project.title),
          year: project.year,
          status: project.status,
          dostFunding: project.dostFunding ? Number(project.dostFunding) : null,
          totalFunding: project.totalFunding
            ? Number(project.totalFunding)
            : null,
          noOfCommunities: project.noOfCommunities,
          noOfIndividualBeneficiaries: project.noOfIndividualBeneficiaries,
        };

        if (!provinceGroups[row.province]) {
          provinceGroups[row.province] = [];
        }
        provinceGroups[row.province].push(row);
        totalDost += row.dostFunding ?? 0;
        totalBeneficiaries += row.noOfIndividualBeneficiaries ?? 0;
      }

      return {
        projects,
        provinceGroups,
        totalDost,
        totalBeneficiaries,
      };
    },
    PROJECT_PDF_EXPORT_TTL,
  );
}
