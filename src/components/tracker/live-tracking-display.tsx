"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { MapPin, User, Footprints, Calendar, Clock } from "lucide-react";
import { Separator } from "@/components/ui/separator";

import { PublicActions } from "@/components/tracker/public-actions";
import { logger } from "@/lib/logger";

interface TrackingLog {
  id: string;
  fromStatus: string;
  toStatus: string;
  classification: string;
  name: string;
  remarks: string | null;
  metadata: string | null;
  timestamp: string | Date;
}

interface Document {
  id: string;
  documentNo: string;
  title: string;
  origin: string;
  routeType: string;
  currentStatus: string;
  isCompleted: boolean;
  description: string | null;
  trackingLogs: TrackingLog[];
  logbookEntry?: {
    id: string;
    type: string;
    code: string;
    date: string | Date;
    time: string;
    documentTitle: string;
    documentType: string | null;
    source: string | null;
    releasedBy: string | null;
    receivedBy: string | null;
    releasedTo: string | null;
    status: string;
    remarks: string | null;
    updatedAt: string | Date;
  } | null;
}

interface LiveTrackingDisplayProps {
  initialDocument: Document;
  autoOpenUpdate?: boolean;
  updateToken?: string;
}

function getMetadataLocation(metadata: string | null) {
  if (!metadata) return null;
  try {
    const parsed = JSON.parse(metadata);
    return parsed?.unitOffice || parsed?.location || null;
  } catch {
    return null;
  }
}

const officeLabels: Record<string, string> = {
  ARD: "Assistant Regional Director",
  ORD: "Office of the Regional Director",
  PSTO: "Provincial S&T Office",
  RPMO: "Regional Project Management Office",
  TO: "Technical Operations",
};

const formatOffice = (value: string | null | undefined) => {
  if (!value) return "Not specified";
  const normalized = value.trim();
  const label = officeLabels[normalized.toUpperCase()];
  return label
    ? `${label} (${normalized.toUpperCase()})`
    : normalized.replace(/_/g, " ");
};

const formatRouteType = (value: string | null | undefined) => {
  if (!value) return "Not specified";
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const formatLogbookType = (value: string | null | undefined) => {
  if (!value) return "Not specified";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
};

const formatTrackingRemarks = (value: string | null | undefined) => {
  if (!value) return null;
  return value === "Document Created via E-Logbook"
    ? "E-Logbook entry registered"
    : value;
};

export function LiveTrackingDisplay({
  initialDocument,
  autoOpenUpdate = false,
  updateToken,
}: LiveTrackingDisplayProps) {
  const [document, setDocument] = useState<Document>(initialDocument);
  const [logs, setLogs] = useState<TrackingLog[]>(initialDocument.trackingLogs);
  const [isCompleted, setIsCompleted] = useState(initialDocument.isCompleted);
  const [currentStatus, setCurrentStatus] = useState(
    initialDocument.currentStatus,
  );

  const refreshTracking = useCallback(async () => {
    const res = await fetch(
      `/api/tracker/log?doc=${initialDocument.documentNo}`,
    );
    if (!res.ok) return;

    const data = await res.json();
    if (!data.document || !data.logs) return;

    setDocument((current) => ({ ...current, ...data.document }));
    setLogs(data.logs);
    setCurrentStatus(
      data.document.currentStatus ||
        data.logs[0]?.toStatus ||
        initialDocument.currentStatus,
    );
    setIsCompleted(Boolean(data.document.isCompleted));
  }, [initialDocument.currentStatus, initialDocument.documentNo]);

  useEffect(() => {
    const pollInterval = setInterval(async () => {
      try {
        await refreshTracking();
      } catch (error) {
        logger.error("Polling error:", error);
      }
    }, 3000); // Poll every 3 seconds

    return () => clearInterval(pollInterval);
  }, [refreshTracking]);

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "done":
      case "received":
      case "completed":
        return "bg-green-500";
      case "ongoing":
      case "in progress":
        return "bg-blue-500";
      case "returned":
        return "bg-yellow-500";
      case "cancelled":
        return "bg-red-500";
      default:
        break;
    }

    switch (status.toUpperCase()) {
      case "PSTO":
        return "bg-blue-500";
      case "ORD":
        return "bg-purple-500";
      case "TO":
        return "bg-green-500";
      case "ARD":
        return "bg-orange-500";
      case "RPMO":
        return "bg-indigo-500";
      default:
        return "bg-gray-500";
    }
  };

  const latestLog = logs[0];
  const logbookEntry = document.logbookEntry;
  const displayTitle = logbookEntry?.documentTitle || document.title;
  const displayStatus =
    logbookEntry?.status || (isCompleted ? "Done" : "Ongoing");
  const displayRemarks = logbookEntry?.remarks || document.description;

  return (
    <>
      {/* Main Header Card */}
      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-3">
              <span className="bg-gray-100 text-gray-600 text-[10px] font-bold px-2.5 py-1 rounded border border-gray-200 uppercase tracking-widest">
                QR Tracking
              </span>
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded border uppercase tracking-widest ${isCompleted ? "bg-green-50 text-green-700 border-green-200" : "bg-blue-50 text-blue-700 border-blue-200"}`}
              >
                {displayStatus}
              </span>
            </div>
            <h1 className="mb-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
              {displayTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
              <span className="text-sm">Tracking Code:</span>
              <span className="break-all text-base font-semibold text-primary sm:text-lg">
                {document.documentNo}
              </span>
            </div>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
            <PublicActions
              documentNo={document.documentNo}
              allowUpdate={autoOpenUpdate}
              autoOpen={autoOpenUpdate}
              updateToken={updateToken}
              onUpdated={refreshTracking}
            />
          </div>
        </div>

        <Separator className="my-5" />

        {/* Key Details Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground uppercase flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Origin
            </span>
            <p className="font-medium text-gray-900">
              {formatOffice(logbookEntry?.source || document.origin)}
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground uppercase flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5" /> Entry Type
            </span>
            <p className="font-medium text-gray-900">
              {logbookEntry
                ? formatLogbookType(logbookEntry.type)
                : formatRouteType(document.routeType)}
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground uppercase flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Logbook Status
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                className={`${getStatusColor(currentStatus)} hover:${getStatusColor(currentStatus)}`}
              >
                {displayStatus}
              </Badge>
              <span className="text-sm font-medium text-gray-900">
                {formatOffice(currentStatus)}
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground uppercase flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Last Updated
            </span>
            <p className="font-medium text-gray-900">
              {latestLog
                ? format(new Date(latestLog.timestamp), "MMM d, yyyy, h:mm a")
                : "N/A"}
            </p>
          </div>
        </div>

        {logbookEntry && (
          <div className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm sm:grid-cols-3">
            <div>
              <span className="text-xs font-medium uppercase text-muted-foreground">
                Released By
              </span>
              <p className="mt-1 font-medium text-gray-900">
                {logbookEntry.releasedBy || "N/A"}
              </p>
            </div>
            <div>
              <span className="text-xs font-medium uppercase text-muted-foreground">
                Received By
              </span>
              <p className="mt-1 font-medium text-gray-900">
                {logbookEntry.receivedBy || "N/A"}
              </p>
            </div>
            <div>
              <span className="text-xs font-medium uppercase text-muted-foreground">
                Released To
              </span>
              <p className="mt-1 font-medium text-gray-900">
                {logbookEntry.releasedTo || "N/A"}
              </p>
            </div>
          </div>
        )}

        {displayRemarks && (
          <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-100">
            <p className="text-sm text-gray-600 leading-relaxed">
              <span className="font-semibold text-gray-900 mr-1">Remarks:</span>
              {displayRemarks}
            </p>
          </div>
        )}
      </div>

      {/* Timeline Section */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">
            Tracking History
          </h2>
          <span className="text-sm text-muted-foreground">
            {logs.length} {logs.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        <div className="relative ml-3 space-y-5 border-l-2 border-gray-200 pl-8">
          {logs.map((log, index) => {
            const isLatest = index === 0;
            const fromStatus = formatOffice(log.fromStatus);
            const toStatus = formatOffice(log.toStatus);
            const movementText =
              log.fromStatus &&
              log.toStatus &&
              log.fromStatus !== log.toStatus ? (
                <>
                  Moved from{" "}
                  <span className="font-medium text-gray-700">
                    {fromStatus}
                  </span>
                </>
              ) : (
                <>
                  Recorded at{" "}
                  <span className="font-medium text-gray-700">{toStatus}</span>
                </>
              );

            return (
              <div key={log.id} className="relative group">
                {/* Timeline Dot */}
                <div
                  className={`absolute -left-[41px] top-6 w-5 h-5 rounded-full border-2 flex items-center justify-center bg-white ${
                    isLatest
                      ? "border-primary text-primary"
                      : "border-gray-300 text-gray-300"
                  }`}
                >
                  {isLatest ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-primary" />
                  ) : (
                    <div className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                  )}
                </div>

                {/* Content Card */}
                <div
                  className={`relative flex flex-col gap-4 rounded-lg border p-4 transition-all duration-200 sm:flex-row sm:p-5 ${
                    isLatest
                      ? "bg-white border-primary/20 shadow-md ring-1 ring-primary/5"
                      : "bg-white border-gray-200 shadow-sm hover:shadow-md"
                  }`}
                >
                  {/* Date & Time Column (Left on Desktop) */}
                  <div className="flex shrink-0 flex-row items-center gap-2 border-b border-gray-100 pb-3 sm:w-36 sm:flex-col sm:items-start sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
                    <span className="text-sm font-bold text-gray-900">
                      {format(new Date(log.timestamp), "MMM d, yyyy")}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {format(new Date(log.timestamp), "h:mm a")}
                    </span>
                  </div>

                  {/* Content Column */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-lg font-bold text-gray-900">
                            {formatOffice(log.toStatus)}
                          </span>
                          {isLatest && (
                            <Badge
                              variant="default"
                              className="text-[10px] h-5 px-1.5 bg-primary/10 text-primary hover:bg-primary/20 border-primary/20 shadow-none"
                            >
                              LATEST
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {movementText}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="text-[10px] h-5 px-2 bg-gray-50 border-gray-200 text-gray-600 uppercase tracking-wide"
                      >
                        {log.classification}
                      </Badge>
                    </div>

                    {formatTrackingRemarks(log.remarks) && (
                      <div className="text-sm text-gray-700 bg-gray-50/50 p-3 rounded-md border border-gray-100 italic">
                        <span>{formatTrackingRemarks(log.remarks)}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-gray-500 pt-2 border-t border-gray-50">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-gray-400" />
                        <span>{log.name || "System"}</span>
                      </div>
                      {getMetadataLocation(log.metadata) && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-gray-400" />
                          <span>{getMetadataLocation(log.metadata)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {logs.length === 0 && (
            <div className="rounded-lg border border-dashed bg-white p-5 text-sm text-muted-foreground">
              No public movement history yet. This entry has been registered and
              is ready for QR updates.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
