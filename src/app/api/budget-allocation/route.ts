import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { invalidateBudgetCache } from "@/lib/db-cache";
import { cachedJsonResponse } from "@/lib/api-response";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince, getScopedProvince } from "@/lib/permissions";
import { budgetAllocationFormSchema } from "@/lib/types";
import {
  getBudgetOverviewData,
  normalizeBudgetProvince,
} from "@/lib/budget-data";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

function validateBudgetBusinessRules(data: {
  allotted: number;
  actualUtilized: number;
}) {
  if (data.actualUtilized > data.allotted) {
    throw new Error("Actual utilized cannot exceed allotted amount");
  }
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.BUDGET_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const scopedProvince = getScopedProvince(session.user as any);
  const page = Number.parseInt(searchParams.get("page") || "1", 10);
  const limit = Number.parseInt(searchParams.get("limit") || "10", 10);
  const yearParam = searchParams.get("year");
  const search = searchParams.get("search");
  const minBudgetParam = searchParams.get("minBudget");
  const maxBudgetParam = searchParams.get("maxBudget");
  const utilizationFilter = searchParams.get("utilizationRate");

  const data = await getBudgetOverviewData({
    scopedProvince,
    year:
      yearParam && yearParam !== "all" ? Number.parseInt(yearParam, 10) : null,
    search,
    minBudget: minBudgetParam ? Number.parseFloat(minBudgetParam) : null,
    maxBudget: maxBudgetParam ? Number.parseFloat(maxBudgetParam) : null,
    utilizationFilter:
      utilizationFilter && utilizationFilter !== "all"
        ? utilizationFilter
        : null,
    page: Number.isNaN(page) ? 1 : page,
    limit: Number.isNaN(limit) ? 25 : limit,
  });

  return cachedJsonResponse(data, { cache: "short" });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.BUDGET_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing budget allocations.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const normalizedProvince = normalizeBudgetProvince(body.province);

  if (!canAccessProvince(session.user as any, normalizedProvince)) {
    return noStoreMutationJson(
      { error: "Cannot manage allocations outside your province" },
      { status: 403 },
    );
  }

  const parsed = budgetAllocationFormSchema.safeParse({
    ...body,
    province: normalizedProvince,
  });
  if (!parsed.success) {
    return noStoreMutationJson(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Invalid budget allocation payload",
      },
      { status: 400 },
    );
  }

  try {
    validateBudgetBusinessRules(parsed.data);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid budget allocation values",
      },
      { status: 400 },
    );
  }

  const provinceAliases =
    parsed.data.province === "CEST_RPMO"
      ? ["CEST_RPMO", "CEST RPMO"]
      : [parsed.data.province];

  const existing = await prisma.budgetAllocation.findFirst({
    where: {
      year: parsed.data.year,
      province: { in: provinceAliases },
    },
  });

  const item = existing
    ? await prisma.budgetAllocation.update({
        where: { id: existing.id },
        data: {
          province: parsed.data.province,
          allotted: parsed.data.allotted,
          ciiGia: parsed.data.ciiGia,
          leverageFund: parsed.data.leverageFund,
          dostInvested: parsed.data.dostInvested,
          actualUtilized: parsed.data.actualUtilized,
          counterpart: parsed.data.counterpart,
          cest2: parsed.data.cest2,
          others: parsed.data.others,
        },
      })
    : await prisma.budgetAllocation.create({
        data: {
          province: parsed.data.province,
          year: parsed.data.year,
          allotted: parsed.data.allotted,
          ciiGia: parsed.data.ciiGia,
          leverageFund: parsed.data.leverageFund,
          dostInvested: parsed.data.dostInvested,
          actualUtilized: parsed.data.actualUtilized,
          counterpart: parsed.data.counterpart,
          cest2: parsed.data.cest2,
          others: parsed.data.others,
        },
      });

  invalidateBudgetCache();
  await logSensitiveMutation(
    req,
    session as any,
    existing ? "BUDGET_ALLOCATION_UPDATE" : "BUDGET_ALLOCATION_CREATE",
    "budget-allocation",
    item.id,
    {
      province: normalizeBudgetProvince(item.province),
      year: item.year,
    },
  );
  return noStoreMutationJson(
    { ...item, province: normalizeBudgetProvince(item.province) },
    { status: 201 },
  );
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.BUDGET_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing budget allocations.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { id, ...data } = body;

  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.budgetAllocation.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson(
      { error: "Allocation not found" },
      { status: 404 },
    );
  if (
    !canAccessProvince(
      session.user as any,
      normalizeBudgetProvince(existing.province),
    )
  ) {
    return noStoreMutationJson(
      { error: "Cannot manage allocations outside your province" },
      { status: 403 },
    );
  }

  const parsed = budgetAllocationFormSchema.safeParse({
    province: normalizeBudgetProvince(existing.province),
    year: existing.year,
    allotted: data.allotted ?? existing.allotted,
    ciiGia: data.ciiGia ?? existing.ciiGia,
    leverageFund: data.leverageFund ?? existing.leverageFund,
    dostInvested: data.dostInvested ?? existing.dostInvested,
    actualUtilized: data.actualUtilized ?? existing.actualUtilized,
    counterpart: data.counterpart ?? existing.counterpart,
    cest2: data.cest2 ?? existing.cest2,
    others: data.others ?? existing.others,
  });
  if (!parsed.success) {
    return noStoreMutationJson(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Invalid budget allocation payload",
      },
      { status: 400 },
    );
  }

  try {
    validateBudgetBusinessRules(parsed.data);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid budget allocation values",
      },
      { status: 400 },
    );
  }

  const item = await prisma.budgetAllocation.update({
    where: { id },
    data: {
      allotted: parsed.data.allotted,
      ciiGia: parsed.data.ciiGia,
      leverageFund: parsed.data.leverageFund,
      dostInvested: parsed.data.dostInvested,
      actualUtilized: parsed.data.actualUtilized,
      counterpart: parsed.data.counterpart,
      cest2: parsed.data.cest2,
      others: parsed.data.others,
    },
  });

  invalidateBudgetCache();
  await logSensitiveMutation(
    req,
    session as any,
    "BUDGET_ALLOCATION_UPDATE",
    "budget-allocation",
    item.id,
    {
      province: normalizeBudgetProvince(item.province),
      year: item.year,
    },
  );
  return noStoreMutationJson({
    ...item,
    province: normalizeBudgetProvince(item.province),
  });
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.BUDGET_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting budget allocations.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.budgetAllocation.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson(
      { error: "Allocation not found" },
      { status: 404 },
    );
  if (
    !canAccessProvince(
      session.user as any,
      normalizeBudgetProvince(existing.province),
    )
  ) {
    return noStoreMutationJson(
      { error: "Cannot manage allocations outside your province" },
      { status: 403 },
    );
  }

  await prisma.budgetAllocation.delete({ where: { id } });
  invalidateBudgetCache();
  await logSensitiveMutation(
    req,
    session as any,
    "BUDGET_ALLOCATION_DELETE",
    "budget-allocation",
    id,
    {
      province: normalizeBudgetProvince(existing.province),
      year: existing.year,
    },
  );
  return noStoreMutationJson({ success: true });
}
