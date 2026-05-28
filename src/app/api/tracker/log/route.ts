import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getLogAction,
  getLogContactNumber,
  getLogUnitOffice,
  isSystemCreationLog,
  normalizeUnitOfficeToStatus,
} from "@/lib/tracker-helpers";
import { TrackingService } from "@/lib/tracking-service";
import { logger } from "@/lib/logger";
import { invalidateLogbookCache } from "@/lib/db-cache";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";
import { verifyPublicLogbookUpdateToken } from "@/lib/public-logbook-token";
import { auth } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { sanitizeString } from "@/lib/sanitize";
import { extractRequestInfo } from "@/lib/activity-logger";
import { getScopedProvince, normalizeProvinceName } from "@/lib/permissions";

const DEFAULT_TRACKER_LOG_LIMIT = 100;
const MAX_TRACKER_LOG_LIMIT = 500;
const TRACKER_LOG_ACTIONS = ["Received", "Released", "Forwarded"] as const;

const trackerLogPostSchema = z
  .object({
    document_no: z.string().trim().min(1).max(512),
    update_token: z.string().trim().max(256).optional().nullable(),
    action: z.enum(TRACKER_LOG_ACTIONS),
    name: z.string().trim().min(1).max(120),
    contact_number: z.string().trim().max(32).optional().nullable(),
    remarks: z.string().trim().max(500).optional().nullable(),
    unit_office: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

function parseLogLimit(searchParams: URLSearchParams) {
  const raw = Number(searchParams.get("limit") || DEFAULT_TRACKER_LOG_LIMIT);
  if (!Number.isFinite(raw)) return DEFAULT_TRACKER_LOG_LIMIT;
  return Math.min(MAX_TRACKER_LOG_LIMIT, Math.max(1, Math.trunc(raw)));
}

function trackerJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

function sanitizeOptionalText(
  value: string | null | undefined,
  maxLength: number,
) {
  const sanitized = sanitizeString(value || "", maxLength);
  return sanitized || null;
}

function sanitizeContactNumber(value: string | null | undefined) {
  const sanitized = sanitizeOptionalText(value, 32);
  if (!sanitized) return null;

  const phoneLike = sanitized.replace(/[^\d+().\-\s]/g, "").trim();
  return phoneLike || null;
}

function parseSubmittedDocumentNo(value: string) {
  const parsed = parseTrackerQrPayload(value);
  const documentNo = sanitizeString(parsed?.documentNo || "", 128);
  return documentNo || null;
}

// POST /api/tracker/log - Add an E-Logbook tracking entry (publicly accessible via QR scan)
export async function POST(req: NextRequest) {
  let rawBody: unknown;

  try {
    rawBody = await req.json();
  } catch {
    return trackerJson({ message: "Invalid JSON body" }, 400);
  }

  const parsedBody = trackerLogPostSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return trackerJson({ message: "Invalid tracker log payload" }, 400);
  }

  const {
    document_no,
    update_token,
    action,
    name,
    contact_number,
    remarks,
    unit_office,
  } = parsedBody.data;

  const documentNo = parseSubmittedDocumentNo(document_no);
  if (!documentNo) {
    return trackerJson({ message: "Document number is required" }, 400);
  }

  const session = await auth();
  const canUpdateAsAuthenticatedUser = hasAnyPermission(session?.user as any, [
    Permissions.LOGBOOK_MANAGE,
    Permissions.TRACKER_MANAGE,
  ]);

  if (
    !canUpdateAsAuthenticatedUser &&
    !(await verifyPublicLogbookUpdateToken(documentNo, update_token))
  ) {
    return trackerJson(
      { message: "This QR link is not authorized to update the E-Logbook." },
      403,
    );
  }

  const sanitizedName = sanitizeString(name, 120);
  const sanitizedRemarks = sanitizeOptionalText(remarks, 500);
  const sanitizedContactNumber = sanitizeContactNumber(contact_number);
  const sanitizedUnitOffice = sanitizeOptionalText(unit_office, 120);

  if (!sanitizedName) {
    return trackerJson({ message: "Name is required" }, 400);
  }

  const document = await prisma.cestDocument.findUnique({
    where: { documentNo },
  });

  if (!document) {
    return trackerJson({ message: "Document not found" }, 404);
  }

  const trackingUpdate = await prisma.$transaction(async (tx) => {
    const previousLog = await tx.cestTrackingLog.findFirst({
      where: { documentId: document.id },
      orderBy: { timestamp: "desc" },
    });

    const unit = normalizeUnitOfficeToStatus(sanitizedUnitOffice);
    const fromStatus = previousLog
      ? previousLog.toStatus
      : document.currentStatus;
    const toStatus = unit;
    const classification = TrackingService.getClassification(
      fromStatus,
      toStatus,
    );
    const isCompleted = TrackingService.isTerminalStatus(
      toStatus,
      document.routeType,
    );

    const log = await tx.cestTrackingLog.create({
      data: {
        documentId: document.id,
        fromStatus,
        toStatus,
        classification,
        name: sanitizedName,
        remarks: sanitizedRemarks || action,
        metadata: JSON.stringify({
          action,
          contactNumber: sanitizedContactNumber,
          unitOffice: sanitizedUnitOffice,
        }),
      },
    });

    await tx.cestDocument.update({
      where: { id: document.id },
      data: {
        currentStatus: toStatus,
        isCompleted,
      },
    });

    return {
      classification,
      fromStatus,
      isCompleted,
      log,
      previousLog,
      toStatus,
    };
  });

  // Automated E-Logbook Logic
  // Logic:
  // - Incoming: PSTO -> RPMO
  // - Outgoing: RPMO -> PSTO
  // - Internal: Within RPMO

  try {
    const logbookType = trackingUpdate.classification.toLowerCase();
    const currentOffice =
      sanitizedUnitOffice || String(trackingUpdate.toStatus);
    const previousOffice = String(trackingUpdate.fromStatus);

    await prisma.logbook.create({
      data: {
        type: logbookType,
        province: session?.user
          ? (getScopedProvince(session.user as any) ??
            normalizeProvinceName((session.user as any).province))
          : null,
        code: document.documentNo,
        date: new Date(),
        time: new Date().toLocaleTimeString("en-US", { hour12: false }),
        documentTitle: document.title,
        documentType: "CEST",
        source: previousOffice,
        releasedBy:
          action === "Released" || action === "Forwarded"
            ? sanitizedName
            : trackingUpdate.previousLog?.name || "N/A",
        receivedBy:
          action === "Received" || action === "Forwarded"
            ? sanitizedName
            : "N/A",
        releasedTo:
          action === "Released" || action === "Forwarded"
            ? currentOffice
            : "N/A",
        status: trackingUpdate.isCompleted ? "Done" : "Ongoing",
        remarks:
          sanitizedRemarks ||
          `Auto-logged from E-Logbook QR: ${action} at ${currentOffice}`,
      },
    });
    invalidateLogbookCache();
  } catch (error) {
    logger.error("Failed to auto-create logbook entry:", error);
    // Don't fail the request if logbook creation fails, just log error
  }

  const requestInfo = extractRequestInfo(req);
  logger.info("Tracker log entry created", {
    documentId: document.id,
    documentNo,
    action,
    actorUserId: session?.user?.id ?? null,
    publicQr: !canUpdateAsAuthenticatedUser,
    fromStatus: trackingUpdate.fromStatus,
    toStatus: trackingUpdate.toStatus,
    ipAddress: requestInfo.ipAddress,
  });

  return trackerJson(
    {
      id: trackingUpdate.log.id,
      document_no: documentNo,
      action,
      name: trackingUpdate.log.name,
      timestamp: trackingUpdate.log.timestamp,
    },
    201,
  );
}

// GET /api/tracker/log?doc=CEST-2025-001 - Get E-Logbook tracking logs
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const docNo = searchParams.get("doc");

  if (!docNo) {
    return trackerJson({ message: "Document number is required" }, 400);
  }

  const documentNo = parseSubmittedDocumentNo(docNo);
  if (!documentNo) {
    return trackerJson({ message: "Document number is required" }, 400);
  }

  const limit = parseLogLimit(searchParams);
  const session = await auth();
  const canViewSensitiveDetails = hasAnyPermission(session?.user as any, [
    Permissions.LOGBOOK_VIEW,
    Permissions.LOGBOOK_MANAGE,
    Permissions.TRACKER_VIEW,
    Permissions.TRACKER_MANAGE,
  ]);

  const document = await prisma.cestDocument.findUnique({
    where: { documentNo },
    select: {
      id: true,
      documentNo: true,
      title: true,
      formLink: true,
      currentStatus: true,
      routeType: true,
      origin: true,
      isCompleted: true,
      description: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!document) {
    return trackerJson({ message: "Document not found" }, 404);
  }

  const visibleLogWhere = {
    documentId: document.id,
    NOT: { remarks: { startsWith: "Document Created" } },
  };

  const [logs, logsTotal, logbookEntry] = await Promise.all([
    prisma.cestTrackingLog.findMany({
      where: visibleLogWhere,
      take: limit,
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      select: {
        id: true,
        classification: true,
        fromStatus: true,
        toStatus: true,
        name: true,
        metadata: true,
        remarks: true,
        timestamp: true,
      },
    }),
    prisma.cestTrackingLog.count({ where: visibleLogWhere }),
    canViewSensitiveDetails
      ? prisma.logbook.findFirst({
          where: { code: document.documentNo },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            type: true,
            code: true,
            date: true,
            time: true,
            documentTitle: true,
            documentType: true,
            source: true,
            releasedBy: true,
            receivedBy: true,
            releasedTo: true,
            status: true,
            remarks: true,
            updatedAt: true,
          },
        })
      : Promise.resolve(null),
  ]);

  const documentPayload = canViewSensitiveDetails
    ? {
        id: document.id,
        documentNo: document.documentNo,
        title: document.title,
        formLink: document.formLink,
        currentStatus: document.currentStatus,
        routeType: document.routeType,
        origin: document.origin,
        isCompleted: document.isCompleted,
        description: document.description,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        logbookEntry,
      }
    : {
        documentNo: document.documentNo,
        title: "Tracking entry",
        currentStatus: document.currentStatus,
        routeType: document.routeType,
        isCompleted: document.isCompleted,
        updatedAt: document.updatedAt,
      };

  const logsPayload = logs.map((log) => {
    const unitOffice = getLogUnitOffice(log);

    if (!canViewSensitiveDetails) {
      return {
        id: log.id,
        action: getLogAction(log),
        classification: log.classification,
        fromStatus: log.fromStatus,
        toStatus: log.toStatus,
        name: null,
        metadata: null,
        contactNumber: null,
        remarks: null,
        unitOffice: null,
        timestamp: log.timestamp,
      };
    }

    return {
      id: log.id,
      action: getLogAction(log),
      classification: log.classification,
      fromStatus: log.fromStatus,
      toStatus: log.toStatus,
      name: log.name,
      metadata: log.metadata,
      contactNumber: getLogContactNumber(log),
      remarks: isSystemCreationLog(log) ? null : log.remarks,
      unitOffice,
      timestamp: log.timestamp,
    };
  });

  return trackerJson({
    document: documentPayload,
    logs: logsPayload,
    logsTotal,
    logsLimit: limit,
    logsHasMore: logs.length < logsTotal,
  });
}
