import {
  LogClassification,
  Prisma,
  TrackingRouteType,
  TrackingStatus,
} from "@prisma/client";
import { format } from "date-fns";

export function isTrackerDocumentCode(code: string | null | undefined) {
  return !!code && code.trim().length > 0;
}

export function normalizeTrackerDocumentCode(code: string | null | undefined) {
  const normalized = code?.trim().toUpperCase();
  return normalized ? normalized : null;
}

export function inferRouteTypeFromLogbookType(type: string) {
  return type === "incoming"
    ? TrackingRouteType.PSTO_INITIATED
    : TrackingRouteType.TO_INITIATED;
}

export function getInitialTrackingStatus(routeType: TrackingRouteType) {
  return routeType === TrackingRouteType.TO_INITIATED
    ? TrackingStatus.TO
    : TrackingStatus.PSTO;
}

export async function generateTrackerDocumentNo(tx: Prisma.TransactionClient) {
  const prefix = `DOC-${format(new Date(), "yyyyMMdd")}-`;

  const lastDoc = await tx.cestDocument.findFirst({
    where: { documentNo: { startsWith: prefix } },
    orderBy: { documentNo: "desc" },
    select: { documentNo: true },
  });

  let nextNumber = 1;
  if (lastDoc) {
    const parts = lastDoc.documentNo.split("-");
    const lastNum = Number(parts[parts.length - 1]);
    if (Number.isFinite(lastNum)) {
      nextNumber = lastNum + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(3, "0")}`;
}

export async function ensureTrackerDocumentForLogbookEntry(
  tx: Prisma.TransactionClient,
  {
    code,
    title,
    remarks,
    type,
    userId,
    userName,
  }: {
    code?: string | null;
    title: string;
    remarks?: string | null;
    type: string;
    userId?: string | null;
    userName?: string | null;
  },
) {
  const normalizedCode = normalizeTrackerDocumentCode(code);
  const routeType = inferRouteTypeFromLogbookType(type);
  const initialStatus = getInitialTrackingStatus(routeType);

  if (normalizedCode) {
    const existing = await tx.cestDocument.findUnique({
      where: { documentNo: normalizedCode },
      select: { id: true },
    });

    if (existing) {
      await tx.cestDocument.update({
        where: { id: existing.id },
        data: {
          title,
          description: remarks || undefined,
        },
      });

      return normalizedCode;
    }
  }

  const documentNo = normalizedCode || (await generateTrackerDocumentNo(tx));

  await tx.cestDocument.create({
    data: {
      documentNo,
      title,
      description: remarks || undefined,
      routeType,
      origin: initialStatus,
      currentStatus: initialStatus,
      trackingLogs: {
        create: {
          fromStatus: initialStatus,
          toStatus: initialStatus,
          classification: LogClassification.INTERNAL,
          userId: userId || undefined,
          name: userName || "System",
          remarks: "E-Logbook entry registered",
        },
      },
    },
  });

  return documentNo;
}
