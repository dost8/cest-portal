import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince, getScopedProvince } from "@/lib/permissions";
import { cachedJsonResponse } from "@/lib/api-response";
import { invalidateFundUtilizationCache } from "@/lib/db-cache";
import { getFundUtilizationOverviewData } from "@/lib/fund-utilization-data";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeString } from "@/lib/sanitize";

const FUND_UTILIZATION_STATUS_VALUES = new Set([
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
]);
const FUND_UTILIZATION_TOTAL_FIELDS = [
  "totalAllotment",
  "totalPlannedPS",
  "totalPlannedMOOE",
  "totalPlannedCO",
  "totalActualPS",
  "totalActualMOOE",
  "totalActualCO",
  "utilizationRate",
] as const;

function parseNonNegativeNumber(value: unknown, field: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${field} must be a non-negative number`);
  }
  return parsed;
}

function pickFundUtilizationData(
  input: Record<string, unknown>,
  includeTotals = true,
) {
  const data: Record<string, unknown> = {};

  if ("projectTitle" in input) {
    data.projectTitle =
      sanitizeString(String(input.projectTitle ?? ""), 240) || null;
  }
  if ("implementingOffice" in input) {
    data.implementingOffice =
      sanitizeString(String(input.implementingOffice ?? ""), 160) || null;
  }
  if ("remarks" in input) {
    data.remarks = sanitizeString(String(input.remarks ?? ""), 1000) || null;
  }
  if ("status" in input) {
    const status = sanitizeString(String(input.status ?? ""), 40).toUpperCase();
    if (!FUND_UTILIZATION_STATUS_VALUES.has(status)) {
      throw new Error("Invalid fund utilization status");
    }
    data.status = status;
  }

  if (includeTotals) {
    for (const field of FUND_UTILIZATION_TOTAL_FIELDS) {
      if (field in input) {
        data[field] = parseNonNegativeNumber(input[field], field);
      }
    }
  }

  return data;
}

// Helper to calculate quarterly and yearly totals
function calculateTotals(expenditure: Record<string, number>) {
  const plannedQ1 =
    (expenditure.plannedJan || 0) +
    (expenditure.plannedFeb || 0) +
    (expenditure.plannedMar || 0);
  const plannedQ2 =
    (expenditure.plannedApr || 0) +
    (expenditure.plannedMay || 0) +
    (expenditure.plannedJun || 0);
  const plannedQ3 =
    (expenditure.plannedJul || 0) +
    (expenditure.plannedAug || 0) +
    (expenditure.plannedSep || 0);
  const plannedQ4 =
    (expenditure.plannedOct || 0) +
    (expenditure.plannedNov || 0) +
    (expenditure.plannedDec || 0);
  const plannedTotal = plannedQ1 + plannedQ2 + plannedQ3 + plannedQ4;

  const actualQ1 =
    (expenditure.actualJan || 0) +
    (expenditure.actualFeb || 0) +
    (expenditure.actualMar || 0);
  const actualQ2 =
    (expenditure.actualApr || 0) +
    (expenditure.actualMay || 0) +
    (expenditure.actualJun || 0);
  const actualQ3 =
    (expenditure.actualJul || 0) +
    (expenditure.actualAug || 0) +
    (expenditure.actualSep || 0);
  const actualQ4 =
    (expenditure.actualOct || 0) +
    (expenditure.actualNov || 0) +
    (expenditure.actualDec || 0);
  const actualTotal = actualQ1 + actualQ2 + actualQ3 + actualQ4;

  return {
    plannedQ1,
    plannedQ2,
    plannedQ3,
    plannedQ4,
    plannedTotal,
    actualQ1,
    actualQ2,
    actualQ3,
    actualQ4,
    actualTotal,
  };
}

// GET: List all fund utilization records
export async function GET(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const year = searchParams.get("year");
  const page = Number.parseInt(searchParams.get("page") || "1", 10);
  const limit = Number.parseInt(searchParams.get("limit") || "10", 10);
  const province = searchParams.get("province");
  const search = searchParams.get("search");

  // If ID provided, return single record with all details
  if (id) {
    const item = await prisma.fundUtilization.findUnique({
      where: { id },
      include: {
        components: {
          orderBy: { sortOrder: "asc" },
          include: {
            expenditures: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        expenditures: {
          orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
        },
      },
    });

    if (!item) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!canAccessProvince(session.user as any, item.province)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(item);
  }

  const scopedProvince = getScopedProvince(session.user as any);
  const data = await getFundUtilizationOverviewData({
    scopedProvince,
    province,
    year: year ? Number.parseInt(year, 10) : null,
    search,
    page: Number.isNaN(page) ? 1 : page,
    limit: Number.isNaN(limit) ? 25 : limit,
  });

  return cachedJsonResponse(data, { cache: "short" });
}

// POST: Create or update fund utilization record
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing fund utilization records.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { province, year, fundSource = "CEST", ...data } = body;

  if (!province || !year) {
    return noStoreMutationJson(
      { error: "Province and year are required" },
      { status: 400 },
    );
  }
  const sanitizedProvince = sanitizeString(String(province), 80);
  const parsedYear = Number.parseInt(String(year), 10);
  const sanitizedFundSource = sanitizeString(String(fundSource), 40) || "CEST";
  if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
    return noStoreMutationJson({ error: "Invalid year" }, { status: 400 });
  }
  if (!canAccessProvince(session.user as any, sanitizedProvince)) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  let safeData: Record<string, unknown>;
  try {
    safeData = pickFundUtilizationData(data);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid fund utilization payload",
      },
      { status: 400 },
    );
  }

  const item = await prisma.fundUtilization.upsert({
    where: {
      province_year_fundSource: {
        province: sanitizedProvince,
        year: parsedYear,
        fundSource: sanitizedFundSource,
      },
    },
    update: {
      ...safeData,
      preparedBy: session.user.id,
      preparedByName: session.user.name,
    },
    create: {
      province: sanitizedProvince,
      year: parsedYear,
      fundSource: sanitizedFundSource,
      ...safeData,
      preparedBy: session.user.id,
      preparedByName: session.user.name,
    },
  });

  invalidateFundUtilizationCache();
  await logSensitiveMutation(
    req,
    session as any,
    "FUND_UTILIZATION_UPSERT",
    "fund-utilization",
    item.id,
    {
      province: item.province,
      year: item.year,
      fundSource: item.fundSource,
    },
  );
  return noStoreMutationJson(item, { status: 201 });
}

// PATCH: Update fund utilization record
export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing fund utilization records.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { id, ...data } = body;

  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.fundUtilization.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson({ error: "Record not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existing.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  let safeData: Record<string, unknown>;
  try {
    safeData = pickFundUtilizationData(data, false);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid fund utilization payload",
      },
      { status: 400 },
    );
  }

  // Recalculate totals from expenditures
  const expenditures = await prisma.fundUtilizationExpenditure.findMany({
    where: { fundUtilizationId: id },
  });

  let totalPlannedPS = 0,
    totalPlannedMOOE = 0,
    totalPlannedCO = 0;
  let totalActualPS = 0,
    totalActualMOOE = 0,
    totalActualCO = 0;
  let totalAllotment = 0;

  for (const exp of expenditures) {
    const totals = calculateTotals(exp as unknown as Record<string, number>);
    totalAllotment += Number(exp.totalAllotment || 0);
    if (exp.type === "PS") {
      totalPlannedPS += totals.plannedTotal;
      totalActualPS += totals.actualTotal;
    } else if (exp.type === "MOOE") {
      totalPlannedMOOE += totals.plannedTotal;
      totalActualMOOE += totals.actualTotal;
    } else {
      totalPlannedCO += totals.plannedTotal;
      totalActualCO += totals.actualTotal;
    }
  }

  const totalActual = totalActualPS + totalActualMOOE + totalActualCO;
  const utilizationRate =
    totalAllotment > 0 ? (totalActual / totalAllotment) * 100 : 0;

  const item = await prisma.fundUtilization.update({
    where: { id },
    data: {
      ...safeData,
      totalAllotment,
      totalPlannedPS,
      totalPlannedMOOE,
      totalPlannedCO,
      totalActualPS,
      totalActualMOOE,
      totalActualCO,
      utilizationRate,
    },
  });

  invalidateFundUtilizationCache();
  await logSensitiveMutation(
    req,
    session as any,
    "FUND_UTILIZATION_UPDATE",
    "fund-utilization",
    item.id,
    {
      province: item.province,
      year: item.year,
      fundSource: item.fundSource,
    },
  );
  return noStoreMutationJson(item);
}

// DELETE: Remove fund utilization record
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting fund utilization records.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.fundUtilization.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson({ error: "Record not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existing.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  await prisma.fundUtilization.delete({ where: { id } });
  invalidateFundUtilizationCache();
  await logSensitiveMutation(
    req,
    session as any,
    "FUND_UTILIZATION_DELETE",
    "fund-utilization",
    id,
    {
      province: existing.province,
      year: existing.year,
      fundSource: existing.fundSource,
    },
  );
  return noStoreMutationJson({ success: true });
}
