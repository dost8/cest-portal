import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";
import { invalidateFundUtilizationCache } from "@/lib/db-cache";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";

const EXPENDITURE_TYPES = new Set(["PS", "MOOE", "CO"]);
const EXPENDITURE_CATEGORIES = new Set([
  "SALARIES_WAGES",
  "OTHER_PERSONNEL_BENEFITS",
  "TRAVELING_EXPENSES",
  "TRAINING_EXPENSES",
  "OFFICE_SUPPLIES",
  "FUEL_OIL_LUBRICANTS",
  "COMMUNICATION_EXPENSES",
  "REPAIRS_MAINTENANCE",
  "INSURANCE_PREMIUMS",
  "REPRESENTATION_EXPENSES",
  "RENT_LEASE",
  "SUBSCRIPTION_EXPENSES",
  "OTHER_MOOE",
  "EQUIPMENT_LGU",
  "CAPITAL_EQUIPMENT",
  "CAPITAL_INFRASTRUCTURE",
  "CAPITAL_OTHER",
  "OTHER",
]);
const EXPENDITURE_AMOUNT_FIELDS = [
  "plannedJan",
  "plannedFeb",
  "plannedMar",
  "plannedApr",
  "plannedMay",
  "plannedJun",
  "plannedJul",
  "plannedAug",
  "plannedSep",
  "plannedOct",
  "plannedNov",
  "plannedDec",
  "actualJan",
  "actualFeb",
  "actualMar",
  "actualApr",
  "actualMay",
  "actualJun",
  "actualJul",
  "actualAug",
  "actualSep",
  "actualOct",
  "actualNov",
  "actualDec",
  "totalAllotment",
] as const;

function parseNonNegativeNumber(value: unknown, field: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${field} must be a non-negative number`);
  }
  return parsed;
}

function pickExpenditureData(
  input: Record<string, unknown>,
  options: { requireCoreFields?: boolean } = {},
) {
  const data: Record<string, unknown> = {};

  if ("componentId" in input) {
    data.componentId = input.componentId
      ? sanitizeId(String(input.componentId))
      : null;
  }
  if ("type" in input) {
    const type = sanitizeString(String(input.type ?? ""), 20).toUpperCase();
    if (!EXPENDITURE_TYPES.has(type))
      throw new Error("Invalid expenditure type");
    data.type = type;
  }
  if ("category" in input) {
    const category = sanitizeString(
      String(input.category ?? ""),
      80,
    ).toUpperCase();
    if (!EXPENDITURE_CATEGORIES.has(category))
      throw new Error("Invalid expenditure category");
    data.category = category;
  }
  if ("description" in input) {
    const description = sanitizeString(String(input.description ?? ""), 500);
    if (options.requireCoreFields && !description)
      throw new Error("Description is required");
    data.description = description;
  }
  if ("remarks" in input) {
    data.remarks = sanitizeString(String(input.remarks ?? ""), 1000) || null;
  }
  if ("sortOrder" in input) {
    const sortOrder = Number(input.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0)
      throw new Error("sortOrder must be a non-negative integer");
    data.sortOrder = sortOrder;
  }

  for (const field of EXPENDITURE_AMOUNT_FIELDS) {
    if (field in input) {
      data[field] = parseNonNegativeNumber(input[field], field);
    }
  }

  if (options.requireCoreFields) {
    if (!("type" in data)) throw new Error("Expenditure type is required");
    if (!("category" in data))
      throw new Error("Expenditure category is required");
    if (!("description" in data)) throw new Error("Description is required");
  }

  return data;
}

// Helper to calculate quarterly and yearly totals
function calculateTotals(
  data: Record<string, number | string | null | undefined>,
) {
  const plannedQ1 =
    (Number(data.plannedJan) || 0) +
    (Number(data.plannedFeb) || 0) +
    (Number(data.plannedMar) || 0);
  const plannedQ2 =
    (Number(data.plannedApr) || 0) +
    (Number(data.plannedMay) || 0) +
    (Number(data.plannedJun) || 0);
  const plannedQ3 =
    (Number(data.plannedJul) || 0) +
    (Number(data.plannedAug) || 0) +
    (Number(data.plannedSep) || 0);
  const plannedQ4 =
    (Number(data.plannedOct) || 0) +
    (Number(data.plannedNov) || 0) +
    (Number(data.plannedDec) || 0);
  const plannedTotal = plannedQ1 + plannedQ2 + plannedQ3 + plannedQ4;

  const actualQ1 =
    (Number(data.actualJan) || 0) +
    (Number(data.actualFeb) || 0) +
    (Number(data.actualMar) || 0);
  const actualQ2 =
    (Number(data.actualApr) || 0) +
    (Number(data.actualMay) || 0) +
    (Number(data.actualJun) || 0);
  const actualQ3 =
    (Number(data.actualJul) || 0) +
    (Number(data.actualAug) || 0) +
    (Number(data.actualSep) || 0);
  const actualQ4 =
    (Number(data.actualOct) || 0) +
    (Number(data.actualNov) || 0) +
    (Number(data.actualDec) || 0);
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

// Helper to recalculate parent fund utilization totals
async function recalculateFundUtilizationTotals(fundUtilizationId: string) {
  const expenditures = await prisma.fundUtilizationExpenditure.findMany({
    where: { fundUtilizationId },
  });

  let totalPlannedPS = 0,
    totalPlannedMOOE = 0,
    totalPlannedCO = 0;
  let totalActualPS = 0,
    totalActualMOOE = 0,
    totalActualCO = 0;
  let totalAllotment = 0;

  for (const exp of expenditures) {
    totalAllotment += exp.totalAllotment;
    if (exp.type === "PS") {
      totalPlannedPS += exp.plannedTotal;
      totalActualPS += exp.actualTotal;
    } else if (exp.type === "MOOE") {
      totalPlannedMOOE += exp.plannedTotal;
      totalActualMOOE += exp.actualTotal;
    } else {
      totalPlannedCO += exp.plannedTotal;
      totalActualCO += exp.actualTotal;
    }
  }

  const totalActual = totalActualPS + totalActualMOOE + totalActualCO;
  const utilizationRate =
    totalAllotment > 0 ? (totalActual / totalAllotment) * 100 : 0;

  await prisma.fundUtilization.update({
    where: { id: fundUtilizationId },
    data: {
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
}

// GET: Get expenditures for a fund utilization record
export async function GET(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.FUND_UTIL_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const fundUtilizationId = searchParams.get("fundUtilizationId");
  const id = searchParams.get("id");

  if (id) {
    const item = await prisma.fundUtilizationExpenditure.findUnique({
      where: { id },
      include: {
        component: true,
        fundUtilization: {
          select: { province: true },
        },
      },
    });
    if (
      item?.fundUtilization &&
      !canAccessProvince(session.user as any, item.fundUtilization.province)
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(item);
  }

  if (!fundUtilizationId) {
    return NextResponse.json(
      { error: "fundUtilizationId required" },
      { status: 400 },
    );
  }

  const items = await prisma.fundUtilizationExpenditure.findMany({
    where: { fundUtilizationId },
    include: {
      component: true,
      fundUtilization: {
        select: { province: true },
      },
    },
    orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
  });
  if (
    items.some(
      (item) =>
        item.fundUtilization &&
        !canAccessProvince(session.user as any, item.fundUtilization.province),
    )
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json(items);
}

// POST: Create expenditure item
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
    "Please sign in again before changing fund utilization expenditures.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { fundUtilizationId, ...data } = body;

  if (!fundUtilizationId) {
    return noStoreMutationJson(
      { error: "fundUtilizationId required" },
      { status: 400 },
    );
  }
  const parent = await prisma.fundUtilization.findUnique({
    where: { id: fundUtilizationId },
    select: { province: true },
  });
  if (!parent) {
    return noStoreMutationJson(
      { error: "Fund utilization record not found" },
      { status: 404 },
    );
  }
  if (!canAccessProvince(session.user as any, parent.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  let safeData: Record<string, unknown>;
  try {
    safeData = pickExpenditureData(data, { requireCoreFields: true });
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid expenditure payload",
      },
      { status: 400 },
    );
  }

  // Calculate quarterly and yearly totals
  const totals = calculateTotals(
    safeData as Record<string, number | string | null | undefined>,
  );
  const totalAllotment =
    "totalAllotment" in safeData
      ? Number(safeData.totalAllotment)
      : totals.plannedTotal;

  const item = await prisma.fundUtilizationExpenditure.create({
    data: {
      fundUtilizationId,
      ...safeData,
      ...totals,
      totalAllotment,
    } as Prisma.FundUtilizationExpenditureUncheckedCreateInput,
  });

  // Recalculate parent totals
  await recalculateFundUtilizationTotals(fundUtilizationId);
  invalidateFundUtilizationCache();

  await logSensitiveMutation(
    req,
    session as any,
    "FUND_EXPENDITURE_CREATE",
    "fund-utilization-expenditure",
    item.id,
    {
      fundUtilizationId,
      province: parent.province,
      type: item.type,
      category: item.category,
    },
  );
  return noStoreMutationJson(item, { status: 201 });
}

// PATCH: Update expenditure item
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
    "Please sign in again before changing fund utilization expenditures.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { id, ...data } = body;

  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.fundUtilizationExpenditure.findUnique({
    where: { id },
    include: {
      fundUtilization: {
        select: { province: true },
      },
    },
  });
  if (!existing)
    return noStoreMutationJson(
      { error: "Expenditure not found" },
      { status: 404 },
    );
  if (
    !canAccessProvince(session.user as any, existing.fundUtilization?.province)
  ) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  let safeData: Record<string, unknown>;
  try {
    safeData = pickExpenditureData(data);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid expenditure payload",
      },
      { status: 400 },
    );
  }

  // Calculate quarterly and yearly totals with merged data
  const mergedData = { ...existing, ...safeData };
  const totals = calculateTotals(
    mergedData as unknown as Record<string, number | string | null | undefined>,
  );
  const totalAllotment =
    "totalAllotment" in safeData
      ? Number(safeData.totalAllotment)
      : existing.totalAllotment;

  const item = await prisma.fundUtilizationExpenditure.update({
    where: { id },
    data: {
      ...safeData,
      ...totals,
      totalAllotment,
    } as Prisma.FundUtilizationExpenditureUncheckedUpdateInput,
  });

  // Recalculate parent totals
  await recalculateFundUtilizationTotals(existing.fundUtilizationId);
  invalidateFundUtilizationCache();

  await logSensitiveMutation(
    req,
    session as any,
    "FUND_EXPENDITURE_UPDATE",
    "fund-utilization-expenditure",
    item.id,
    {
      fundUtilizationId: existing.fundUtilizationId,
      province: existing.fundUtilization?.province ?? null,
      type: item.type,
      category: item.category,
    },
  );
  return noStoreMutationJson(item);
}

// DELETE: Remove expenditure item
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
    "Please sign in again before deleting fund utilization expenditures.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.fundUtilizationExpenditure.findUnique({
    where: { id },
    include: {
      fundUtilization: {
        select: { province: true },
      },
    },
  });
  if (!existing)
    return noStoreMutationJson(
      { error: "Expenditure not found" },
      { status: 404 },
    );
  if (
    !canAccessProvince(session.user as any, existing.fundUtilization?.province)
  ) {
    return noStoreMutationJson(
      { error: "Cannot manage records outside your province" },
      { status: 403 },
    );
  }

  await prisma.fundUtilizationExpenditure.delete({ where: { id } });

  // Recalculate parent totals
  await recalculateFundUtilizationTotals(existing.fundUtilizationId);
  invalidateFundUtilizationCache();

  await logSensitiveMutation(
    req,
    session as any,
    "FUND_EXPENDITURE_DELETE",
    "fund-utilization-expenditure",
    id,
    {
      fundUtilizationId: existing.fundUtilizationId,
      province: existing.fundUtilization?.province ?? null,
      type: existing.type,
      category: existing.category,
    },
  );
  return noStoreMutationJson({ success: true });
}
