import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { optimizedProjectSelect } from "@/lib/db-optimizer";
import { invalidateProjectCache } from "@/lib/db-cache";
import { cachedJsonResponse, mutationResponse } from "@/lib/api-response";
import { projectFormSchema, userRoles } from "@/lib/types";
import {
  canAccessProvince,
  canCreateProject,
  getProjectVisibilityFilter,
} from "@/lib/permissions";
import { applyCompletedProjectLiquidationRule } from "@/lib/project-status";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { invalidateReportCaches } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { stripHtml } from "@/lib/plain-text";
import {
  logSensitiveMutation,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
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

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session)
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const pageSize = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("pageSize") || "10")),
    );
    const skip = (page - 1) * pageSize;

    const role = session.user.role as (typeof userRoles)[number];
    const userProvince = session.user.province;

    const filters: Record<string, unknown>[] = [{ deleted: false }];
    const visibilityFilter = getProjectVisibilityFilter({
      id: session.user.id,
      role,
      province: userProvince,
      email: session.user.email,
    });

    if (Object.keys(visibilityFilter).length > 0) {
      filters.push(visibilityFilter);
    }

    if (searchParams.get("province"))
      filters.push({ province: searchParams.get("province") });
    if (searchParams.get("year"))
      filters.push({ year: parseInt(searchParams.get("year")!) });
    if (searchParams.get("status"))
      filters.push({ status: searchParams.get("status") });
    if (searchParams.get("liquidationStatus"))
      filters.push({
        liquidationStatus: searchParams.get("liquidationStatus"),
      });
    if (searchParams.get("donationStatus"))
      filters.push({ donationStatus: searchParams.get("donationStatus") });
    if (searchParams.get("fundSource")) {
      filters.push({
        fundSource: {
          contains: searchParams.get("fundSource"),
          mode: "insensitive",
        },
      });
    }

    const cestEntryPoint = searchParams.get("cestEntryPoint");
    const cestEntryPointWhere = getCestEntryPointWhere(cestEntryPoint);
    if (cestEntryPointWhere) filters.push(cestEntryPointWhere);

    const beneficiaryTypeWhere = getBeneficiaryTypeWhere(
      searchParams.get("beneficiaryType"),
    );
    if (beneficiaryTypeWhere) filters.push(beneficiaryTypeWhere);

    const search = searchParams.get("search");
    if (search) {
      filters.push({
        OR: [
          { cestCode: { contains: search, mode: "insensitive" } },
          { title: { contains: search, mode: "insensitive" } },
          { projectLeader: { contains: search, mode: "insensitive" } },
          { secondaryProjectLeader: { contains: search, mode: "insensitive" } },
          { implementingAgency: { contains: search, mode: "insensitive" } },
          {
            secondaryImplementingAgency: {
              contains: search,
              mode: "insensitive",
            },
          },
        ],
      });
    }

    const where = filters.length === 1 ? filters[0] : { AND: filters };
    const sortField = PROJECT_SORT_FIELDS.has(searchParams.get("sort") || "")
      ? (searchParams.get("sort") as string)
      : "cestCode";
    const sortOrder = searchParams.get("sort")
      ? searchParams.get("order") === "asc"
        ? "asc"
        : "desc"
      : "desc";

    // Fetches projects with pagination and total count
    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where: where as any,
        select: optimizedProjectSelect,
        orderBy: { [sortField]: sortOrder },
        skip,
        take: pageSize,
      }),
      prisma.project.count({ where: where as any }),
    ]);

    return cachedJsonResponse(
      { projects, total, page, pageSize },
      { cache: "short" },
    );
  } catch (error) {
    logger.error("GET /api/projects error:", error);
    return NextResponse.json(
      { message: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session)
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    // 1. Permission Check
    const user = {
      id: session.user.id,
      role: session.user.role as (typeof userRoles)[number],
      province: session.user.province,
      email: session.user.email,
    };

    if (!canCreateProject(user)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    const recentSessionError = await requireRecentMutationSession(
      req,
      session as any,
      "Please sign in again before creating projects.",
    );
    if (recentSessionError) return recentSessionError;

    const body = await req.json();
    const isDraft = body.isDraft === true;

    // 2. Validation
    let data;
    try {
      if (isDraft) {
        data = projectFormSchema.partial().parse(body);
      } else {
        data = projectFormSchema.parse(body);
      }
    } catch (validationError) {
      if (validationError instanceof z.ZodError) {
        return NextResponse.json(
          {
            message: "Validation Error",
            errors: (validationError as any).errors || validationError.issues,
          },
          { status: 400 },
        );
      }
      throw validationError;
    }

    // 3. Data Integrity Checks
    if (!canAccessProvince(user, data.province)) {
      return NextResponse.json(
        { message: "You can only create projects in your assigned province" },
        { status: 403 },
      );
    }

    const resolvedCestCode = data.cestCode ?? `DRAFT-${Date.now()}`;
    const existing = data.cestCode
      ? await prisma.project.findUnique({
          where: { cestCode: resolvedCestCode },
        })
      : null;

    if (existing) {
      return NextResponse.json(
        { message: "A project with this CEST Code already exists" },
        { status: 409 },
      );
    }

    // 4. Database Creation with Transaction & Audit Logging
    // Executes project creation and audit logging atomically
    const lifecycleData = applyCompletedProjectLiquidationRule({
      status: data.status ?? "ONGOING",
      liquidationStatus: data.liquidationStatus ?? "FOR_LIQUIDATION",
    });
    const title = stripHtml(data.title) || "(Draft)";

    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          cestCode: resolvedCestCode,
          title,
          year: data.year ?? new Date().getFullYear(),
          province: data.province ?? "LEYTE",
          implementingAgency: data.implementingAgency ?? "",
          projectLeader: data.projectLeader ?? "",
          projectLeaderEmail: data.projectLeaderEmail,
          projectLeaderMobile: data.projectLeaderMobile,
          secondaryImplementingAgency: data.secondaryImplementingAgency,
          secondaryProjectLeader: data.secondaryProjectLeader,
          secondaryProjectLeaderEmail: data.secondaryProjectLeaderEmail,
          secondaryProjectLeaderMobile: data.secondaryProjectLeaderMobile,
          agencyEmail: data.agencyEmail,
          agencyContactPerson: data.agencyContactPerson,
          agencyMobile: data.agencyMobile,
          fundSource: data.fundSource ?? "DOST",
          amountDisbursed: data.amountDisbursed,
          internallyManaged: data.internallyManaged,
          projectType: data.projectType,
          dostFunding: data.dostFunding ?? 0,
          counterpartFundingSource: data.counterpartFundingSource,
          counterpartFunding: data.counterpartFunding,
          secondaryFundingSource: data.secondaryFundingSource,
          secondaryFunding: data.secondaryFunding,
          totalFunding: data.totalFunding ?? 0,

          dateOfFundRelease: data.dateOfFundRelease
            ? new Date(data.dateOfFundRelease)
            : null,
          checkLddapNo: data.checkLddapNo,
          projectStart: data.projectStart ? new Date(data.projectStart) : null,
          projectEnd: data.projectEnd ? new Date(data.projectEnd) : null,
          extensionRealignment: data.extensionRealignment,
          semestralDeadline: data.semestralDeadline
            ? new Date(data.semestralDeadline)
            : null,
          firstSemestralDeadline: data.firstSemestralDeadline,
          secondSemestralDeadline: data.secondSemestralDeadline,
          semestralReportingDeadline: data.semestralReportingDeadline
            ? new Date(data.semestralReportingDeadline)
            : null,
          firstSemestralReport: data.firstSemestralReport,
          secondSemestralReport: data.secondSemestralReport,
          liquidationDueDate: data.liquidationDueDate
            ? new Date(data.liquidationDueDate)
            : null,

          status: lifecycleData.status,
          liquidationStatus: lifecycleData.liquidationStatus,
          donationStatus: data.donationStatus ?? "NOT_APPLICABLE",

          technologyDeployed: JSON.stringify(data.technologyDeployed || []),
          noOfTechnologiesDeployed: data.noOfTechnologiesDeployed,
          specificTechDeployed: data.specificTechDeployed,
          cestEntryPoints: JSON.stringify(data.cestEntryPoints || []),
          cestHealth: data.cestHealth ?? false,
          cestEconomic: data.cestEconomic ?? false,
          cestDrrm: data.cestDrrm ?? false,
          cestEnvironmental: data.cestEnvironmental ?? false,
          cestHrd: data.cestHrd ?? false,
          trainingToBeConducted: data.trainingToBeConducted,

          nameOfGroupBeneficiaries: data.nameOfGroupBeneficiaries,
          isGIDA: data.isGIDA ?? false,
          isConflictArea: data.isConflictArea ?? false,
          isWomensOrg: data.isWomensOrg ?? false,
          isIndigenousPeople: data.isIndigenousPeople ?? false,
          isMarginalizedCommunity: data.isMarginalizedCommunity ?? false,
          noOfCommunities: data.noOfCommunities,
          noOfGroupBeneficiaries: data.noOfGroupBeneficiaries,
          individualBeneficiariesMale: data.individualBeneficiariesMale,
          individualBeneficiariesFemale: data.individualBeneficiariesFemale,
          noOfIndividualBeneficiaries: data.noOfIndividualBeneficiaries,
          pwdBeneficiaries: data.pwdBeneficiaries,
          seniorCitizenBeneficiaries: data.seniorCitizenBeneficiaries,
          farmerBeneficiaries: data.farmerBeneficiaries,
          fisherfolkBeneficiaries: data.fisherfolkBeneficiaries,
          personsDeprivedOfLiberty: data.personsDeprivedOfLiberty,
          fourPsCount: data.fourPsCount,
          noOf4PsBeneficiaries: data.noOf4PsBeneficiaries,

          incomeBefore: data.incomeBefore,
          incomeAfter: data.incomeAfter,
          incomeChangePercent: data.incomeChangePercent,
          productionBefore: data.productionBefore,
          productionAfter: data.productionAfter,
          productionChangePercent: data.productionChangePercent,
          employmentBefore: data.employmentBefore,
          employmentAfter: data.employmentAfter,
          employmentChangePercent: data.employmentChangePercent,

          dateLiquidated: data.dateLiquidated
            ? new Date(data.dateLiquidated)
            : null,
          amountLiquidated: data.amountLiquidated,
          unexpendedBudget: data.unexpendedBudget,
          utilizationOfFundsStatus: data.utilizationOfFundsStatus,
          utilizationRate: data.utilizationRate,

          driveLink: data.driveLink,
          objectives: data.objectives,
          accomplishments: data.accomplishments,
          impactToLocality: data.impactToLocality,
          remarks: data.remarks,
          isDraft: data.isDraft ?? false,

          latitude: data.latitude,
          longitude: data.longitude,
          municipality: data.municipality,
          barangay: data.barangay,
          locationDescription: data.locationDescription,
          geoTagMethod: data.geoTagMethod,
          geoTaggedAt: data.latitude && data.longitude ? new Date() : null,
          geoTaggedBy:
            data.latitude && data.longitude ? session.user.name : null,
        },
      });

      // 5. Enhanced Audit Logging
      // Records project creation event for accountability
      await logAudit({
        userId: session.user.id,
        resourceType: "project",
        resourceId: newProject.id,
        projectId: newProject.id,
        action: "CREATE",
        newData: newProject as any, // In a real app, you might pick specific fields to avoid huge logs
      });

      return newProject;
    });

    invalidateProjectCache();
    invalidateReportCaches();
    await logSensitiveMutation(
      req,
      session as any,
      "PROJECT_CREATE",
      "project",
      project.id,
      {
        province: project.province,
        year: project.year,
        isDraft: project.isDraft,
      },
    );

    return mutationResponse(project, 201);
  } catch (error) {
    logger.error("POST /api/projects error:", error);
    return NextResponse.json(
      { message: "Internal Server Error" },
      { status: 500 },
    );
  }
}
