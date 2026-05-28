/** Projects Page Component */
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { ProjectListClient } from "@/components/projects/project-list-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import {
  getBeneficiaryTypeWhere,
  getCestEntryPointWhere,
} from "@/lib/project-analytics-filters";

const PROJECT_SORT_FIELDS = new Set([
  "cestCode",
  "title",
  "province",
  "year",
  "projectLeader",
  "status",
  "liquidationStatus",
  "donationStatus",
  "updatedAt",
]);

export const metadata = {
  title: "Projects",
};

interface SearchParams {
  page?: string;
  search?: string;
  province?: string;
  year?: string;
  status?: string;
  liquidationStatus?: string;
  donationStatus?: string;
  fundSource?: string;
  cestEntryPoint?: string;
  beneficiaryType?: string;
  sort?: string;
  order?: string;
  pageSize?: string;
}

export default async function ProjectsPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    redirect("/403");
  }

  const role = session.user.role;
  const userProvince = session.user.province;

  const page = Math.max(1, parseInt(searchParams.page || "1"));
  const pageSize = Math.min(
    100,
    Math.max(1, parseInt(searchParams.pageSize || "10")),
  );
  const skip = (page - 1) * pageSize;

  const filters: Record<string, unknown>[] = [{ deleted: false }];
  const visibilityFilter = getProjectVisibilityFilter({
    id: session.user.id,
    role: role as any,
    province: userProvince,
    email: session.user.email,
  });

  if (Object.keys(visibilityFilter).length > 0) {
    filters.push(visibilityFilter);
  }

  if (searchParams.province) filters.push({ province: searchParams.province });
  if (searchParams.year) filters.push({ year: parseInt(searchParams.year) });
  if (searchParams.status) filters.push({ status: searchParams.status });
  if (searchParams.liquidationStatus)
    filters.push({ liquidationStatus: searchParams.liquidationStatus });
  if (searchParams.donationStatus)
    filters.push({ donationStatus: searchParams.donationStatus });
  if (searchParams.fundSource) {
    filters.push({
      fundSource: { contains: searchParams.fundSource, mode: "insensitive" },
    });
  }
  const cestEntryPointWhere = getCestEntryPointWhere(
    searchParams.cestEntryPoint,
  );
  if (cestEntryPointWhere) filters.push(cestEntryPointWhere);

  const beneficiaryTypeWhere = getBeneficiaryTypeWhere(
    searchParams.beneficiaryType,
  );
  if (beneficiaryTypeWhere) filters.push(beneficiaryTypeWhere);

  if (searchParams.search) {
    filters.push({
      OR: [
        { cestCode: { contains: searchParams.search, mode: "insensitive" } },
        { title: { contains: searchParams.search, mode: "insensitive" } },
        {
          projectLeader: { contains: searchParams.search, mode: "insensitive" },
        },
        {
          secondaryProjectLeader: {
            contains: searchParams.search,
            mode: "insensitive",
          },
        },
        {
          implementingAgency: {
            contains: searchParams.search,
            mode: "insensitive",
          },
        },
        {
          secondaryImplementingAgency: {
            contains: searchParams.search,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  const where = filters.length === 1 ? filters[0] : { AND: filters };
  const sortField = PROJECT_SORT_FIELDS.has(searchParams.sort || "")
    ? (searchParams.sort as string)
    : "cestCode";
  const sortOrder = searchParams.sort
    ? searchParams.order === "asc"
      ? "asc"
      : "desc"
    : "desc";

  const [
    projects,
    totalCount,
    distinctYears,
    ongoingCount,
    completedCount,
    draftsCount,
    missingGeoCount,
  ] = await Promise.all([
    prisma.project.findMany({
      where: where as any,
      orderBy: { [sortField]: sortOrder },
      skip,
      take: pageSize,
      select: {
        id: true,
        cestCode: true,
        title: true,
        province: true,
        year: true,
        projectLeader: true,
        secondaryProjectLeader: true,
        status: true,
        liquidationStatus: true,
        donationStatus: true,
        firstSemestralDeadline: true,
        secondSemestralDeadline: true,
        semestralDeadline: true,
        latitude: true,
        longitude: true,
        isDraft: true,
        updatedAt: true,
      },
    }),
    prisma.project.count({ where: where as any }),
    prisma.project.findMany({
      where: where as any,
      select: { year: true },
      distinct: ["year"],
      orderBy: { year: "desc" },
    }),
    prisma.project.count({
      where: { AND: [where as any, { status: "ONGOING" }] },
    }),
    prisma.project.count({
      where: {
        AND: [where as any, { status: { in: ["COMPLETED", "CLEARED"] } }],
      },
    }),
    prisma.project.count({ where: { AND: [where as any, { isDraft: true }] } }),
    prisma.project.count({
      where: {
        AND: [where as any, { OR: [{ latitude: null }, { longitude: null }] }],
      },
    }),
  ]);

  const availableYears = distinctYears.map((r: any) => r.year as number);
  const totalPages = Math.ceil(totalCount / pageSize);

  const serializedProjects = projects.map((p: any) => ({
    ...p,
    semestralDeadline: p.semestralDeadline?.toISOString() || null,
    updatedAt: p.updatedAt.toISOString(),
  }));

  return (
    <ProjectListClient
      projects={serializedProjects}
      totalCount={totalCount}
      ongoingCount={ongoingCount}
      completedCount={completedCount}
      draftsCount={draftsCount}
      missingGeoCount={missingGeoCount}
      totalPages={totalPages}
      currentPage={page}
      pageSize={pageSize}
      role={role}
      searchParams={searchParams as Record<string, string | undefined>}
      availableYears={availableYears}
    />
  );
}
