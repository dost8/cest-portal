import {
  CestTrackingLog,
  LogClassification,
  TrackingStatus,
} from "@prisma/client";

type TrackerMetadata = {
  action?: string | null;
  contactNumber?: string | null;
  unitOffice?: string | null;
  location?: string | null;
};

function safeParseMetadata(
  metadata: string | null | undefined,
): TrackerMetadata {
  if (!metadata) return {};
  try {
    const parsed = JSON.parse(metadata);
    return typeof parsed === "object" && parsed
      ? (parsed as TrackerMetadata)
      : {};
  } catch {
    return {};
  }
}

export function normalizeUnitOfficeToStatus(
  unitOffice: string | null | undefined,
): TrackingStatus {
  const value = (unitOffice || "").trim().toUpperCase();

  if (!value) return TrackingStatus.RPMO;
  if (value.includes("ARD")) return TrackingStatus.ARD;
  if (value.includes("ORD")) return TrackingStatus.ORD;
  if (value.includes("TO")) return TrackingStatus.TO;
  if (value.includes("PSTO")) return TrackingStatus.PSTO;

  return TrackingStatus.RPMO;
}

export function classificationToAction(
  classification: LogClassification,
): "Received" | "Released" | "Forwarded" {
  if (classification === LogClassification.INCOMING) return "Received";
  if (classification === LogClassification.OUTGOING) return "Released";
  return "Forwarded";
}

export function getLogAction(
  log: Pick<CestTrackingLog, "classification" | "metadata" | "remarks">,
): "Received" | "Released" | "Forwarded" | null {
  const metadata = safeParseMetadata(log.metadata);
  const action = metadata.action;

  if (
    action === "Received" ||
    action === "Released" ||
    action === "Forwarded"
  ) {
    return action;
  }

  if (log.remarks === "Document Created") return null;

  return classificationToAction(log.classification);
}

export function getLogUnitOffice(
  log: Pick<CestTrackingLog, "metadata" | "toStatus">,
): string | null {
  const metadata = safeParseMetadata(log.metadata);
  return metadata.unitOffice || metadata.location || log.toStatus;
}

export function getLogContactNumber(
  log: Pick<CestTrackingLog, "metadata">,
): string | null {
  const metadata = safeParseMetadata(log.metadata);
  return metadata.contactNumber || null;
}

export function isSystemCreationLog(
  log: Pick<CestTrackingLog, "remarks" | "name">,
): boolean {
  return !!log.remarks?.startsWith("Document Created");
}
