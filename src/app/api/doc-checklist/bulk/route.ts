import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { canAccessProvince } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
      return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
    }
    const recentSessionError = await requireRecentMutationSession(
      request,
      session as any,
      "Please sign in again before bulk-changing checklists.",
    );
    if (recentSessionError) return recentSessionError;

    const { ids, field, value } = await request.json();

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return noStoreMutationJson({ error: "Invalid IDs" }, { status: 400 });
    }

    if (!field || typeof value !== "boolean") {
      return noStoreMutationJson(
        { error: "Invalid field or value" },
        { status: 400 },
      );
    }

    // Validate field name
    const validFields = [
      "afr",
      "terminalReports",
      "par",
      "lep",
      "personnelList",
      "rci",
      "rd",
      "copyOfOr",
      "jev",
      "insuranceWarranty",
      "scheduleAP",
      "reportIncome",
      "certCompletion",
      "form14",
      "acctAfr",
      "acctLep",
    ];

    if (!validFields.includes(field)) {
      return noStoreMutationJson(
        { error: "Invalid field name" },
        { status: 400 },
      );
    }

    const items = await prisma.liquidationDocChecklist.findMany({
      where: { id: { in: ids } },
      include: { project: { select: { province: true } } },
    });

    if (items.length !== ids.length) {
      return noStoreMutationJson(
        { error: "One or more checklist entries were not found" },
        { status: 404 },
      );
    }

    const hasScopedAccess = items.every((item) =>
      canAccessProvince(session.user as any, item.project?.province),
    );

    if (!hasScopedAccess) {
      return noStoreMutationJson(
        { error: "Cannot manage checklists outside your province" },
        { status: 403 },
      );
    }

    // Perform bulk update
    const result = await prisma.liquidationDocChecklist.updateMany({
      where: {
        id: { in: ids },
      },
      data: {
        [field]: value,
      },
    });

    await logSensitiveMutation(
      request,
      session as any,
      "LIQUIDATION_CHECKLIST_BULK_UPDATE",
      "liquidation-doc-checklist",
      undefined,
      {
        count: result.count,
        field,
        value,
      },
    );
    return noStoreMutationJson({
      message: "Bulk update successful",
      updatedCount: result.count,
    });
  } catch (error) {
    logger.error("Bulk update error:", error);
    return noStoreMutationJson(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
