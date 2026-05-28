import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  formatProjectExportDate,
  getProjectExportScope,
  toProjectExportNumber,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

async function getGeoExportData(
  user: {
    id: string;
    role: string;
    province?: string;
    email?: string;
  },
  filters?: {
    search?: string;
    province?: string;
    municipality?: string;
    fundSource?: string;
    entryPoint?: string;
    status?: string;
    geoReview?: string;
    yearFrom?: number;
    yearTo?: number;
  },
) {
  const search = filters?.search?.trim();
  const province = filters?.province?.trim();
  const municipality = filters?.municipality?.trim();
  const fundSource = filters?.fundSource?.trim();
  const entryPoint = filters?.entryPoint?.trim();
  const status = filters?.status?.trim();
  const geoReview = filters?.geoReview?.trim();
  const yearFrom =
    typeof filters?.yearFrom === "number" && !Number.isNaN(filters.yearFrom)
      ? filters.yearFrom
      : null;
  const yearTo =
    typeof filters?.yearTo === "number" && !Number.isNaN(filters.yearTo)
      ? filters.yearTo
      : null;

  const extraWhere: Record<string, unknown> = {
    latitude: { not: null },
    longitude: { not: null },
  };

  if (municipality) {
    extraWhere.municipality = municipality;
  }

  if (fundSource) {
    extraWhere.fundSource = fundSource;
  }

  if (status) {
    extraWhere.status = status;
  }

  if (geoReview) {
    extraWhere.geoReviewStatus = geoReview;
  }

  if (entryPoint) {
    extraWhere[entryPoint] = true;
  }

  if (yearFrom || yearTo) {
    extraWhere.year = {
      ...(yearFrom ? { gte: yearFrom } : {}),
      ...(yearTo ? { lte: yearTo } : {}),
    };
  }

  if (search) {
    extraWhere.OR = [
      { cestCode: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
      { projectLeader: { contains: search, mode: "insensitive" } },
      { implementingAgency: { contains: search, mode: "insensitive" } },
    ];
  }

  const scope = getProjectExportScope(
    user,
    province ? [province] : undefined,
    undefined,
    extraWhere,
  );

  return dbCache.get(
    `projectExport:geo:${JSON.stringify({
      visibilityFilter: scope.visibilityFilter,
      province: province ?? null,
      municipality: municipality ?? null,
      fundSource: fundSource ?? null,
      entryPoint: entryPoint ?? null,
      status: status ?? null,
      geoReview: geoReview ?? null,
      yearFrom,
      yearTo,
      search: search ?? null,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: scope.where as any,
        orderBy: [{ province: "asc" }, { cestCode: "asc" }],
        select: {
          cestCode: true,
          title: true,
          province: true,
          year: true,
          status: true,
          latitude: true,
          longitude: true,
          municipality: true,
          barangay: true,
          locationDescription: true,
          geoTagMethod: true,
          geoTaggedAt: true,
          geoTaggedBy: true,
          geoReviewStatus: true,
          geoReviewedAt: true,
          geoReviewedBy: true,
          geoReviewNotes: true,
          projectLeader: true,
          noOfIndividualBeneficiaries: true,
          dostFunding: true,
        },
      });

      return projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        year: project.year,
        status: project.status,
        latitude: Number(project.latitude),
        longitude: Number(project.longitude),
        municipality: project.municipality || "",
        barangay: project.barangay || "",
        locationDescription: project.locationDescription || "",
        geoTagMethod: project.geoTagMethod || "",
        geoTaggedAt: formatProjectExportDate(project.geoTaggedAt),
        geoTaggedBy: project.geoTaggedBy || "",
        geoReviewStatus: project.geoReviewStatus || "UNREVIEWED",
        geoReviewedAt: formatProjectExportDate(project.geoReviewedAt),
        geoReviewedBy: project.geoReviewedBy || "",
        geoReviewNotes: project.geoReviewNotes || "",
        projectLeader: project.projectLeader || "",
        beneficiaries: project.noOfIndividualBeneficiaries || "",
        dostFunding: toProjectExportNumber(project.dostFunding),
      }));
    },
    5 * 60 * 1000,
  );
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.PROJECT_GEO_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const yearFromParam = searchParams.get("yearFrom");
  const yearToParam = searchParams.get("yearTo");

  const rows = await getGeoExportData(
    {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    {
      search: searchParams.get("search") || undefined,
      province: searchParams.get("province") || undefined,
      municipality: searchParams.get("municipality") || undefined,
      fundSource: searchParams.get("fundSource") || undefined,
      entryPoint: searchParams.get("entryPoint") || undefined,
      status: searchParams.get("status") || undefined,
      geoReview: searchParams.get("geoReview") || undefined,
      yearFrom: yearFromParam ? Number.parseInt(yearFromParam, 10) : undefined,
      yearTo: yearToParam ? Number.parseInt(yearToParam, 10) : undefined,
    },
  );

  const headers = [
    "CEST Code",
    "Title",
    "Province",
    "Year",
    "Status",
    "Latitude",
    "Longitude",
    "Municipality",
    "Barangay",
    "Location Description",
    "Geo-Tag Method",
    "Tagged At",
    "Tagged By",
    "Geo Review Status",
    "Geo Reviewed At",
    "Geo Reviewed By",
    "Geo Review Notes",
    "Project Leader",
    "Beneficiaries",
    "DOST Funding",
  ];

  const csvRows = rows.map((row) => [
    csvCell(row.cestCode),
    csvCell(row.title),
    csvCell(row.province),
    csvCell(row.year),
    csvCell(row.status),
    csvCell(row.latitude),
    csvCell(row.longitude),
    csvCell(row.municipality),
    csvCell(row.barangay),
    csvCell(row.locationDescription),
    csvCell(row.geoTagMethod),
    csvCell(row.geoTaggedAt),
    csvCell(row.geoTaggedBy),
    csvCell(row.geoReviewStatus),
    csvCell(row.geoReviewedAt),
    csvCell(row.geoReviewedBy),
    csvCell(row.geoReviewNotes),
    csvCell(row.projectLeader),
    csvCell(row.beneficiaries),
    csvCell(row.dostFunding),
  ]);

  const csv = [headers.join(","), ...csvRows.map((row) => row.join(","))].join(
    "\n",
  );
  const timestamp = new Date().toISOString().split("T")[0];
  await logDataExport(req, session.user as any, "geo-csv", {
    rowCount: rows.length,
    province: searchParams.get("province") || null,
    yearFrom: yearFromParam ?? null,
    yearTo: yearToParam ?? null,
  });

  return new NextResponse(csv, {
    headers: exportHeaders("text/csv", `cest-geo-data-${timestamp}.csv`),
  });
}
