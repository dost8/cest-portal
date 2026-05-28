import { prisma } from "@/lib/prisma";
import {
  TrackingStatus,
  TrackingRouteType,
  LogClassification,
} from "@prisma/client";
import { invalidateLogbookCache } from "@/lib/db-cache";
import {
  ensureTrackerDocumentForLogbookEntry,
  normalizeTrackerDocumentCode,
} from "@/lib/logbook-tracker";

function getTrackingCodeCandidates(code: string) {
  const trimmed = code.trim();
  const normalized = normalizeTrackerDocumentCode(trimmed);
  return Array.from(
    new Set([trimmed, normalized].filter((value): value is string => !!value)),
  );
}

async function getLatestLogbookEntry(codeCandidates: string[]) {
  if (codeCandidates.length === 0) return null;

  return prisma.logbook.findFirst({
    where: { code: { in: codeCandidates } },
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
  });
}

// Define the workflow paths
const FLOW_PSTO: TrackingStatus[] = [
  TrackingStatus.PSTO,
  TrackingStatus.ORD,
  TrackingStatus.TO,
];

const FLOW_TO: TrackingStatus[] = [
  TrackingStatus.TO,
  TrackingStatus.ARD,
  TrackingStatus.ORD,
  TrackingStatus.TO,
  TrackingStatus.PSTO,
];

export class TrackingService {
  /**
   * Determine the next status in the workflow
   */
  static getNextStatus(
    currentStatus: TrackingStatus,
    routeType: TrackingRouteType,
  ): TrackingStatus | null {
    const flow =
      routeType === TrackingRouteType.PSTO_INITIATED ? FLOW_PSTO : FLOW_TO;
    const currentIndex = flow.indexOf(currentStatus);

    if (currentIndex === -1 || currentIndex === flow.length - 1) {
      return null; // End of flow or invalid status
    }

    return flow[currentIndex + 1];
  }

  static isTerminalStatus(
    status: TrackingStatus,
    routeType: TrackingRouteType,
  ): boolean {
    const flow =
      routeType === TrackingRouteType.PSTO_INITIATED ? FLOW_PSTO : FLOW_TO;
    return flow[flow.length - 1] === status;
  }

  /**
   * Determine the log classification based on movement
   */
  static getClassification(
    from: TrackingStatus,
    to: TrackingStatus,
  ): LogClassification {
    // Incoming: PSTO -> Any RPMO (ORD, ARD, TO)
    if (from === TrackingStatus.PSTO && to !== TrackingStatus.PSTO) {
      return LogClassification.INCOMING;
    }

    // Outgoing: Any RPMO -> PSTO
    if (from !== TrackingStatus.PSTO && to === TrackingStatus.PSTO) {
      return LogClassification.OUTGOING;
    }

    // Internal: Within RPMO
    return LogClassification.INTERNAL;
  }

  /**
   * Get document by tracking code
   */
  static async getDocument(code: string) {
    const codeCandidates = getTrackingCodeCandidates(code);
    if (codeCandidates.length === 0) return null;

    let document = await prisma.cestDocument.findUnique({
      where: { documentNo: codeCandidates[0] },
      include: {
        trackingLogs: {
          orderBy: { timestamp: "desc" },
          include: {
            user: {
              select: { name: true, email: true },
            },
          },
        },
      },
    });

    if (!document && codeCandidates[1]) {
      document = await prisma.cestDocument.findUnique({
        where: { documentNo: codeCandidates[1] },
        include: {
          trackingLogs: {
            orderBy: { timestamp: "desc" },
            include: {
              user: {
                select: { name: true, email: true },
              },
            },
          },
        },
      });
    }

    if (!document) {
      const logbookEntry = await prisma.logbook.findFirst({
        where: { code: { in: codeCandidates } },
        orderBy: { createdAt: "desc" },
      });

      if (logbookEntry) {
        const documentNo = await prisma.$transaction((tx) =>
          ensureTrackerDocumentForLogbookEntry(tx, {
            code: logbookEntry.code,
            title: logbookEntry.documentTitle,
            remarks: logbookEntry.remarks,
            type: logbookEntry.type,
            userName: "System",
          }),
        );

        document = await prisma.cestDocument.findUnique({
          where: { documentNo },
          include: {
            trackingLogs: {
              orderBy: { timestamp: "desc" },
              include: {
                user: {
                  select: { name: true, email: true },
                },
              },
            },
          },
        });
      }
    }

    if (!document) return null;

    const logbookEntry = await getLatestLogbookEntry(
      getTrackingCodeCandidates(document.documentNo),
    );
    const nextStatus = this.getNextStatus(
      document.currentStatus,
      document.routeType,
    );

    return { ...document, logbookEntry, nextStatus };
  }

  /**
   * Process a tracking update (scan)
   */
  static async processScan({
    code,
    userId,
    userName,
    remarks,
    location,
  }: {
    code: string;
    userId?: string;
    userName?: string;
    remarks?: string;
    location?: string;
  }) {
    const codeCandidates = getTrackingCodeCandidates(code);
    if (codeCandidates.length === 0) {
      throw new Error("Document not found");
    }

    let document = await prisma.cestDocument.findUnique({
      where: { documentNo: codeCandidates[0] },
    });

    if (!document) {
      document = codeCandidates[1]
        ? await prisma.cestDocument.findUnique({
            where: { documentNo: codeCandidates[1] },
          })
        : null;

      if (!document) {
        throw new Error("Document not found");
      }
    }

    if (document.isCompleted) {
      throw new Error("Document workflow is already completed");
    }

    const nextStatus = this.getNextStatus(
      document.currentStatus,
      document.routeType,
    );

    if (!nextStatus) {
      // Logic for completion if already at last step?
      // If getNextStatus returns null, it implies we are at the end.
      // But we shouldn't be scanning if it's already completed.
      // Maybe we mark as completed?
      await prisma.cestDocument.update({
        where: { id: document.id },
        data: { isCompleted: true },
      });
      return { message: "Workflow completed", document };
    }

    const classification = this.getClassification(
      document.currentStatus,
      nextStatus,
    );

    // Transaction to update document and create log
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Log Entry
      const log = await tx.cestTrackingLog.create({
        data: {
          documentId: document.id,
          fromStatus: document.currentStatus,
          toStatus: nextStatus,
          classification,
          userId,
          name: userName || "System",
          remarks,
          metadata: location ? JSON.stringify({ location }) : undefined,
        },
      });

      // 2. Update Document Status
      const updatedDoc = await tx.cestDocument.update({
        where: { id: document.id },
        data: {
          currentStatus: nextStatus,
          isCompleted: this.isTerminalStatus(nextStatus, document.routeType),
        },
      });

      // 3. Create Generic Logbook Entry (for compatibility/requirements)
      await tx.logbook.create({
        data: {
          type: classification.toLowerCase(),
          code: document.documentNo,
          date: new Date(),
          time: new Date().toLocaleTimeString("en-US", { hour12: false }),
          documentTitle: document.title,
          documentType: "CEST",
          source: document.currentStatus, // From.
          releasedBy: userName || "System", // Current user.
          receivedBy: "Next Unit", // Receiving unit placeholder.
          // Scanning at ORD means ORD received it.
          releasedTo: nextStatus,
          status: "Ongoing",
          remarks:
            remarks ||
            `Auto-logged: ${document.currentStatus} -> ${nextStatus}`,
        },
      });

      return { log, updatedDoc };
    });

    invalidateLogbookCache();

    return result;
  }

  /**
   * Create a new tracking document
   */
  static async createDocument({
    title,
    documentNo,
    routeType,
    description,
    userId,
  }: {
    title: string;
    documentNo: string;
    routeType: TrackingRouteType;
    description?: string;
    userId?: string;
  }) {
    // Initial status depends on route type
    const initialStatus =
      routeType === TrackingRouteType.PSTO_INITIATED
        ? TrackingStatus.PSTO
        : TrackingStatus.TO;

    return prisma.cestDocument.create({
      data: {
        title,
        documentNo,
        routeType,
        description,
        origin: initialStatus,
        currentStatus: initialStatus,
        trackingLogs: {
          create: {
            fromStatus: initialStatus,
            toStatus: initialStatus, // Initial creation log
            classification: LogClassification.INTERNAL, // Or maybe a new type "CREATED"? Using INTERNAL for now
            userId,
            name: "System",
            remarks: "Document Created",
          },
        },
      },
    });
  }
}

type PublicTrackingDocumentSource = NonNullable<
  Awaited<ReturnType<typeof TrackingService.getDocument>>
>;

function sanitizePublicText(value: string | null | undefined, maxLength = 500) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, maxLength)
    : value;
}

function sanitizePublicMetadata(_raw: string | null | undefined) {
  return null;
}

export function toPublicTrackingDocument(
  document: PublicTrackingDocumentSource,
) {
  return {
    id: document.id,
    documentNo: document.documentNo,
    title: "Tracking entry",
    origin: document.origin,
    routeType: document.routeType,
    currentStatus: document.currentStatus,
    isCompleted: document.isCompleted,
    description: null,
    nextStatus: document.nextStatus,
    trackingLogs: document.trackingLogs
      .filter((log) => !log.remarks?.startsWith("Document Created"))
      .map((log) => ({
        id: log.id,
        fromStatus: log.fromStatus,
        toStatus: log.toStatus,
        classification: log.classification,
        name: null,
        remarks: null,
        metadata: sanitizePublicMetadata(log.metadata),
        timestamp: log.timestamp,
      })),
    logbookEntry: document.logbookEntry
      ? {
          id: document.logbookEntry.id,
          type: document.logbookEntry.type,
          code: document.logbookEntry.code,
          date: document.logbookEntry.date,
          time: document.logbookEntry.time,
          documentTitle: "Tracking entry",
          documentType: sanitizePublicText(
            document.logbookEntry.documentType,
            120,
          ),
          source: sanitizePublicText(document.logbookEntry.source, 120),
          releasedBy: null,
          receivedBy: null,
          releasedTo: sanitizePublicText(document.logbookEntry.releasedTo, 120),
          status: document.logbookEntry.status,
          remarks: null,
          updatedAt: document.logbookEntry.updatedAt,
        }
      : null,
  };
}
