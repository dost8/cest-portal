import type { MapProject } from "@/components/map/map-types";
import { dbCache } from "@/lib/db-cache";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const MAP_PROJECTS_TTL = 60 * 1000;
const MAP_PROJECT_DETAIL_TTL = 60 * 1000;

interface MapDataUser {
  id: string;
  role: string;
  province?: string | null;
  email?: string | null;
}

function parseStringArray(value: string | null | undefined): string[] {
  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export async function getMapProjectsData(
  user: MapDataUser,
): Promise<MapProject[]> {
  const where = {
    deleted: false,
    ...getProjectVisibilityFilter({
      id: user.id,
      role: user.role as any,
      province: user.province ?? undefined,
      email: user.email ?? undefined,
    } as any),
  };

  return dbCache.get(
    `mapProjects:${JSON.stringify(where)}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: where as any,
        select: {
          id: true,
          cestCode: true,
          title: true,
          province: true,
          municipality: true,
          barangay: true,
          year: true,
          projectLeader: true,
          status: true,
          dostFunding: true,
          latitude: true,
          longitude: true,
          noOfIndividualBeneficiaries: true,
          fundSource: true,
          implementingAgency: true,
          cestHealth: true,
          cestEconomic: true,
          cestDrrm: true,
          cestEnvironmental: true,
          cestHrd: true,
          geoReviewStatus: true,
          geoReviewedAt: true,
          geoReviewedBy: true,
        },
        orderBy: { updatedAt: "desc" },
      });

      return projects.map((project) => ({
        ...project,
        dostFunding: Number(project.dostFunding),
        technologyDeployed: [],
        cestEntryPoints: [],
        geoReviewStatus: (project.geoReviewStatus || "UNREVIEWED") as any,
        geoReviewedAt: project.geoReviewedAt
          ? project.geoReviewedAt.toISOString()
          : null,
        geoReviewNotes: null,
      }));
    },
    MAP_PROJECTS_TTL,
  );
}

export async function getMapProjectDetail(
  user: MapDataUser,
  projectId: string,
): Promise<MapProject | null> {
  const visibilityWhere = getProjectVisibilityFilter({
    id: user.id,
    role: user.role as any,
    province: user.province ?? undefined,
    email: user.email ?? undefined,
  } as any);

  return dbCache.get(
    `mapProjectDetail:${projectId}:${JSON.stringify(visibilityWhere)}`,
    async () => {
      const project = await prisma.project.findFirst({
        where: {
          id: projectId,
          deleted: false,
          ...(visibilityWhere as any),
        },
        select: {
          id: true,
          cestCode: true,
          title: true,
          province: true,
          municipality: true,
          barangay: true,
          year: true,
          projectLeader: true,
          status: true,
          technologyDeployed: true,
          dostFunding: true,
          latitude: true,
          longitude: true,
          noOfIndividualBeneficiaries: true,
          fundSource: true,
          implementingAgency: true,
          cestEntryPoints: true,
          cestHealth: true,
          cestEconomic: true,
          cestDrrm: true,
          cestEnvironmental: true,
          cestHrd: true,
          geoReviewStatus: true,
          geoReviewedAt: true,
          geoReviewedBy: true,
          geoReviewNotes: true,
        },
      });

      if (!project) return null;

      return {
        ...project,
        dostFunding: Number(project.dostFunding),
        technologyDeployed: parseStringArray(project.technologyDeployed),
        cestEntryPoints: parseStringArray(project.cestEntryPoints),
        geoReviewStatus: (project.geoReviewStatus || "UNREVIEWED") as any,
        geoReviewedAt: project.geoReviewedAt
          ? project.geoReviewedAt.toISOString()
          : null,
      };
    },
    MAP_PROJECT_DETAIL_TTL,
  );
}
