import { NextRequest } from "next/server";
import { z } from "zod";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { prisma } from "@/lib/prisma";
import {
  ApiRouteError,
  handleRouteError,
  parseJsonBody,
  parseSearchParams,
} from "@/lib/api-route";
import {
  sanitizeNullableText,
  serializeSanitizedValue,
} from "@/lib/input-sanitize";
import { noStoreJson, requireRecentReportSession } from "@/lib/report-security";
import { hasPermission } from "@/lib/rbac";
import { sanitizeId } from "@/lib/sanitize";

const MAX_SAVED_REPORTS_PER_USER = 50;
const MAX_SAVED_REPORT_JSON_LENGTH = 10_000;

const savedReportSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.union([z.string().max(240), z.null()]).optional(),
  filters: z.unknown(),
  chartType: z.union([z.string().max(40), z.null()]).optional(),
  layout: z.unknown().optional(),
});

const deleteQuerySchema = z.object({
  id: z
    .string()
    .min(1)
    .transform((value) => sanitizeId(value)),
});

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.REPORT_VIEW)) {
      throw new ApiRouteError("Forbidden", { status: 403 });
    }

    const savedReports = await prisma.savedReport.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    });

    return noStoreJson(savedReports);
  } catch (error) {
    return handleRouteError(req, error, "saved-report-fetch");
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.REPORT_VIEW)) {
      throw new ApiRouteError("Forbidden", { status: 403 });
    }
    const staleSessionResponse = await requireRecentReportSession(
      req,
      session as any,
    );
    if (staleSessionResponse) return staleSessionResponse;

    const body = await parseJsonBody(req, savedReportSchema);
    const name = sanitizeNullableText(body.name, 80);

    if (!name) {
      throw new ApiRouteError("Report name is required", { status: 400 });
    }

    const savedReportCount = await prisma.savedReport.count({
      where: { userId: session.user.id },
    });
    if (savedReportCount >= MAX_SAVED_REPORTS_PER_USER) {
      throw new ApiRouteError("Saved report limit reached", { status: 429 });
    }

    const filters = serializeSanitizedValue(body.filters);
    const layout =
      body.layout === undefined ? null : serializeSanitizedValue(body.layout);
    if (
      filters.length > MAX_SAVED_REPORT_JSON_LENGTH ||
      (layout?.length ?? 0) > MAX_SAVED_REPORT_JSON_LENGTH
    ) {
      throw new ApiRouteError("Saved report payload is too large", {
        status: 413,
      });
    }

    const savedReport = await prisma.savedReport.create({
      data: {
        name,
        description: sanitizeNullableText(body.description, 240),
        filters,
        chartType: sanitizeNullableText(body.chartType, 40),
        layout,
        userId: session.user.id,
      },
    });

    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "SAVED_REPORT_CREATE",
      resource: "saved-report",
      resourceId: savedReport.id,
      metadata: { chartType: savedReport.chartType },
      ipAddress,
      userAgent,
    });

    return noStoreJson(savedReport);
  } catch (error) {
    return handleRouteError(req, error, "saved-report-create");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.REPORT_VIEW)) {
      throw new ApiRouteError("Forbidden", { status: 403 });
    }
    const staleSessionResponse = await requireRecentReportSession(
      req,
      session as any,
    );
    if (staleSessionResponse) return staleSessionResponse;

    const { id } = parseSearchParams(
      new URL(req.url).searchParams,
      deleteQuerySchema,
    );
    if (!id) {
      throw new ApiRouteError("Report not found or not authorized", {
        status: 404,
      });
    }

    const deletedReport = await prisma.savedReport.deleteMany({
      where: {
        id,
        userId: session.user.id,
      },
    });

    if (deletedReport.count === 0) {
      throw new ApiRouteError("Report not found or not authorized", {
        status: 404,
      });
    }

    const { ipAddress, userAgent } = extractRequestInfo(req);
    await logActivity({
      userId: session.user.id,
      action: "SAVED_REPORT_DELETE",
      resource: "saved-report",
      resourceId: id,
      ipAddress,
      userAgent,
    });

    return noStoreJson({ message: "Report deleted successfully" });
  } catch (error) {
    return handleRouteError(req, error, "saved-report-delete");
  }
}
