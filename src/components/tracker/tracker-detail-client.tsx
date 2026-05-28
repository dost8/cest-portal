"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
// Using Dialog for delete confirmation to match Projects modal
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowLeft,
  QrCode,
  Plus,
  Loader2,
  ArrowDownCircle,
  ArrowUpCircle,
  Send,
  User,
  MapPin,
  Pencil,
  Trash2,
  ExternalLink,
  Printer,
  Download,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { toPng } from "html-to-image";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { pixelHeightClass } from "@/lib/csp-style-classes";

const UNIT_OFFICES = [
  "CEST",
  "CEST RPMO",
  "CEST TO",
  "TO (Technical Operations)",
  "ORD (Office of the Regional Director)",
  "FAS Budget",
  "FAS Accounting",
  "PSTO Biliran",
  "PSTO Leyte",
  "PSTO Southern Leyte",
  "PSTO Samar",
  "PSTO Northern Samar",
  "PSTO Eastern Samar",
  "Other",
];

const TRACKER_DETAIL_LOG_LIMIT = 100;

interface TrackingLog {
  id: number;
  action: string | null;
  classification: string;
  fromStatus: string;
  toStatus: string;
  name: string | null;
  contactNumber: string | null;
  remarks: string | null;
  unitOffice: string | null;
  timestamp: string;
}

interface DocumentDetail {
  id: number;
  documentNo: string;
  title: string;
  formLink: string | null;
  createdAt: string;
  updatedAt: string;
  currentStatus?: string;
  routeType?: string;
  origin?: string;
  isCompleted?: boolean;
  description?: string | null;
  trackingLogs: TrackingLog[];
  trackingLogTotal: number;
  trackingLogsHasMore: boolean;
}

export function TrackerDetailClient({ documentNo }: { documentNo: string }) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showLogDialog, setShowLogDialog] = useState(false);
  const [logAction, setLogAction] = useState<
    "Received" | "Released" | "Forwarded"
  >("Received");
  const [logName, setLogName] = useState("");
  const [logContact, setLogContact] = useState("");
  const [logRemarks, setLogRemarks] = useState("");
  const [logUnit, setLogUnit] = useState("");
  const [logUnitOther, setLogUnitOther] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit title state
  const [editingTitle, setEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  // Delete log state
  const [deleteLogId, setDeleteLogId] = useState<number | null>(null);
  const [deletingLog, setDeletingLog] = useState(false);

  // QR Template modal
  const [showQrModal, setShowQrModal] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [qrTemplateHeight, setQrTemplateHeight] = useState(200);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const handlePrintQr = () => {
    iframeRef.current?.contentWindow?.print();
  };

  const handleDownloadQr = async () => {
    setDownloading(true);
    try {
      const iframe = iframeRef.current;
      if (!iframe || !iframe.contentDocument?.body) {
        throw new Error("QR template not ready");
      }
      // Target the card element for a clean capture without extra whitespace
      const target =
        (iframe.contentDocument.querySelector(".page") as HTMLElement) ||
        iframe.contentDocument.body;
      const dataUrl = await toPng(target, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const a = globalThis.document.createElement("a");
      a.href = dataUrl;
      a.download = `QR-Template-${documentNo}.png`;
      a.click();
    } catch {
      toast({ title: "Download failed", variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  const resizeIframeToContent = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) return;
      const target = (doc.querySelector(".page") as HTMLElement) || doc.body;
      const height = Math.max(
        target.scrollHeight || 0,
        target.offsetHeight || 0,
        (doc.documentElement && doc.documentElement.scrollHeight) || 0,
      );
      setQrTemplateHeight(height);
    } catch {
      // ignore cross-origin or other errors
    }
  };

  const fetchDocument = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/tracker/log?doc=${encodeURIComponent(documentNo)}&limit=${TRACKER_DETAIL_LOG_LIMIT}`,
      );
      if (!res.ok) {
        toast({
          title: "Error",
          description: "Document not found",
          variant: "destructive",
        });
        return;
      }
      const data = await res.json();
      setDocument({
        id: data.document.id,
        documentNo: data.document.documentNo,
        title: data.document.title,
        formLink: data.document.formLink ?? null,
        createdAt: data.document.createdAt ?? "",
        updatedAt: data.document.updatedAt ?? "",
        currentStatus: data.document.currentStatus,
        routeType: data.document.routeType,
        origin: data.document.origin,
        isCompleted: data.document.isCompleted,
        description: data.document.description ?? null,
        trackingLogs: data.logs,
        trackingLogTotal: data.logsTotal ?? data.logs?.length ?? 0,
        trackingLogsHasMore: Boolean(data.logsHasMore),
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to load document",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [documentNo, toast]);

  useEffect(() => {
    fetchDocument();
  }, [fetchDocument]);

  const handleLogSubmit = async () => {
    if (!logName.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const unitOffice = logUnit === "Other" ? logUnitOther : logUnit;
      const res = await fetch("/api/tracker/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_no: documentNo,
          action: logAction,
          name: logName.trim(),
          contact_number: logContact || null,
          remarks: logRemarks || null,
          unit_office: unitOffice || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast({
          title: "Error",
          description: data.message,
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Action logged successfully" });
      setShowLogDialog(false);
      setLogName("");
      setLogContact("");
      setLogRemarks("");
      setLogUnit("");
      setLogUnitOther("");
      fetchDocument();
    } catch {
      toast({
        title: "Error",
        description: "Failed to log action",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditTitle = () => {
    if (!document) return;
    setEditTitle(document.title);
    setEditingTitle(true);
  };

  const handleSaveTitle = async () => {
    if (!document || !editTitle.trim()) return;
    setSavingTitle(true);
    try {
      const res = await fetch(`/api/tracker/${document.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          formLink: document.formLink,
        }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Title updated" });
      setEditingTitle(false);
      fetchDocument();
    } catch {
      toast({
        title: "Error",
        description: "Failed to update title",
        variant: "destructive",
      });
    } finally {
      setSavingTitle(false);
    }
  };

  const handleDeleteLog = async () => {
    if (!deleteLogId) return;
    setDeletingLog(true);
    try {
      const res = await fetch(`/api/tracker/log/${deleteLogId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      toast({ title: "Log entry deleted" });
      setDeleteLogId(null);
      fetchDocument();
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete log entry",
        variant: "destructive",
      });
    } finally {
      setDeletingLog(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-8 w-36 rounded-md" />
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-28 rounded-md" />
          </div>
        </div>
        {/* Summary cards skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-border bg-card p-6 space-y-3"
            >
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </div>
        {/* Timeline card skeleton */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <Skeleton className="h-5 w-40" />
          <div className="space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Document not found</p>
        <Link href="/tracker">
          <Button variant="outline" className="mt-4">
            Back to Tracker
          </Button>
        </Link>
      </div>
    );
  }

  const lastLog = document.trackingLogs[0] || null;
  const canManage = can(Permissions.TRACKER_MANAGE);
  const totalTrackingActions =
    document.trackingLogTotal ?? document.trackingLogs.length;

  const actionIcon = (action: string | null) => {
    if (action === "Received") return <ArrowDownCircle className="h-5 w-5" />;
    if (action === "Released") return <ArrowUpCircle className="h-5 w-5" />;
    return <Send className="h-5 w-5" />;
  };

  const actionColor = (action: string | null) => {
    if (action === "Received")
      return {
        dot: "bg-green-100 text-green-600",
        badge: "border-green-200 text-green-700 bg-green-50",
      };
    if (action === "Released")
      return {
        dot: "bg-orange-100 text-orange-600",
        badge: "border-orange-200 text-orange-700 bg-orange-50",
      };
    return {
      dot: "bg-blue-100 text-blue-600",
      badge: "border-blue-200 text-blue-700 bg-blue-50",
    };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight">
                {document.documentNo}
              </h1>
              {/* badge removed per request - status/action shown in timeline view */}
            </div>
            {/* Title */}
            <p className="text-muted-foreground text-sm">
              View document tracking history
            </p>
            {document.formLink && (
              <a
                href={document.formLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-500 hover:underline flex items-center gap-1 mt-1"
              >
                <ExternalLink className="h-3 w-3" /> View Linked Form
              </a>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/tracker">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Back</span>
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowQrModal(true)}
          >
            <QrCode className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Print QR Template</span>
          </Button>
          {canManage && (
            <Button variant="outline" size="sm" onClick={handleEditTitle}>
              <Pencil className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Edit Title</span>
            </Button>
          )}
          {canManage && (
            <Button size="sm" onClick={() => setShowLogDialog(true)}>
              <Plus className="h-4 w-4 mr-1 sm:mr-2" />
              Log Action
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Total Actions</div>
            <div className="text-2xl font-bold mt-1">
              {totalTrackingActions}
            </div>
            {document.trackingLogsHasMore && (
              <div className="text-xs text-muted-foreground mt-1">
                Showing latest {document.trackingLogs.length}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Current Status</div>
            <div className="text-2xl font-bold mt-1">
              {lastLog?.toStatus || document.currentStatus || "No activity"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Last Location</div>
            <div className="text-xl font-bold mt-1 truncate">
              {lastLog?.unitOffice || "—"}
            </div>
            {document.createdAt && (
              <div className="text-xs text-muted-foreground mt-1">
                Registered{" "}
                {format(new Date(document.createdAt), "MMMM d, yyyy")}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Tracking Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {document.trackingLogsHasMore && (
            <p className="mb-4 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Showing latest {document.trackingLogs.length} of{" "}
              {totalTrackingActions} tracking actions.
            </p>
          )}
          {document.trackingLogs.length === 0 ? (
            <div className="py-8">
              <EmptyState
                title="No tracking logs"
                description="No tracking actions have been recorded for this document."
              />
            </div>
          ) : (
            <div className="relative space-y-0">
              {/* Vertical line */}
              <div className="absolute left-[19px] top-0 bottom-0 w-0.5 bg-border" />

              {document.trackingLogs.map((log) => (
                <div
                  key={log.id}
                  className="relative flex gap-4 pb-6 last:pb-0 group"
                >
                  {/* Timeline dot */}
                  <div
                    className={`relative z-10 flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${actionColor(log.action).dot}`}
                  >
                    {actionIcon(log.action)}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 pt-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant="outline"
                        className={actionColor(log.action).badge}
                      >
                        {log.action}
                      </Badge>
                      <span className="text-sm font-medium flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {log.name || "System"}
                      </span>
                      {log.unitOffice && (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {log.unitOffice}
                        </span>
                      )}
                      {canManage && (
                        <button
                          className="ml-auto text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity"
                          onClick={() => setDeleteLogId(log.id)}
                          aria-label="Delete log entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {format(new Date(log.timestamp), "MMMM d, yyyy — h:mm a")}
                    </p>
                    {log.remarks && (
                      <p className="text-sm text-muted-foreground mt-1.5">
                        <span className="italic">
                          &ldquo;{log.remarks}&rdquo;
                        </span>
                      </p>
                    )}
                    {log.contactNumber && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Contact: {log.contactNumber}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Log Action Dialog */}
      <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log Tracking Action</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Select Action *</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={logAction === "Received" ? "default" : "outline"}
                  className={`flex-1 ${logAction === "Received" ? "bg-green-600 hover:bg-green-700" : ""}`}
                  onClick={() => setLogAction("Received")}
                >
                  Received
                </Button>
                <Button
                  type="button"
                  variant={logAction === "Released" ? "default" : "outline"}
                  className={`flex-1 ${logAction === "Released" ? "bg-orange-600 hover:bg-orange-700" : ""}`}
                  onClick={() => setLogAction("Released")}
                >
                  Released
                </Button>
                <Button
                  type="button"
                  variant={logAction === "Forwarded" ? "default" : "outline"}
                  className={`flex-1 ${logAction === "Forwarded" ? "bg-blue-600 hover:bg-blue-700" : ""}`}
                  onClick={() => setLogAction("Forwarded")}
                >
                  Forwarded
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="logName">Your Name *</Label>
              <Input
                id="logName"
                value={logName}
                onChange={(e) => setLogName(e.target.value)}
                placeholder="Enter your name"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="logContact">Contact Number</Label>
                <Input
                  id="logContact"
                  value={logContact}
                  onChange={(e) => setLogContact(e.target.value)}
                  placeholder="Enter your contact number"
                />
              </div>
              <div className="space-y-2">
                <Label>Unit/Office</Label>
                <Select value={logUnit} onValueChange={setLogUnit}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a unit or office" />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_OFFICES.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {logUnit === "Other" && (
              <Input
                value={logUnitOther}
                onChange={(e) => setLogUnitOther(e.target.value)}
                placeholder="Enter the unit or office name"
                className="text-sm"
              />
            )}
            <div className="space-y-2">
              <Label htmlFor="logRemarks">Remarks</Label>
              <Textarea
                id="logRemarks"
                value={logRemarks}
                onChange={(e) => setLogRemarks(e.target.value)}
                placeholder="Enter remarks or notes"
                rows={2}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowLogDialog(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleLogSubmit}
              disabled={submitting || !logName.trim()}
            >
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Log Confirmation (use Dialog like Projects) */}
      <Dialog
        open={!!deleteLogId}
        onOpenChange={(open) => {
          if (!open) setDeleteLogId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Log Entry</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This action cannot be undone. The log entry and its data will be
              permanently deleted.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteLogId(null)}
              disabled={deletingLog}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDeleteLog}
              disabled={deletingLog}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingLog ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Title Dialog */}
      <Dialog open={editingTitle} onOpenChange={setEditingTitle}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Document Title</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-title" className="text-sm font-medium">
                Document Title
              </label>
              <Input
                id="edit-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveTitle();
                  if (e.key === "Escape") setEditingTitle(false);
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingTitle(false)}
              disabled={savingTitle}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveTitle}
              disabled={savingTitle || !editTitle.trim()}
            >
              {savingTitle && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR Template Preview Modal */}
      <Dialog open={showQrModal} onOpenChange={setShowQrModal}>
        <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] p-0 flex flex-col">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>QR Template — {documentNo}</DialogTitle>
          </DialogHeader>
          <div className="px-4">
            <iframe
              ref={iframeRef}
              src={`/tracker/qr-template?doc=${documentNo}`}
              className={`w-full border-0 block overflow-hidden ${pixelHeightClass(qrTemplateHeight)}`}
              scrolling="no"
              onLoad={() => {
                resizeIframeToContent();
                // in case images load slightly after, run again shortly
                setTimeout(resizeIframeToContent, 200);
              }}
            />
          </div>
          <DialogFooter className="gap-2 p-4 pt-2 border-t">
            <Button variant="outline" onClick={() => setShowQrModal(false)}>
              Close
            </Button>
            <Button
              variant="outline"
              onClick={handleDownloadQr}
              disabled={downloading}
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-2" />
              )}
              Download
            </Button>
            <Button onClick={handlePrintQr}>
              <Printer className="h-4 w-4 mr-2" />
              Print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
