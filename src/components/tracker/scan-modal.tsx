"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

interface ScanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentNo: string;
}

interface DocumentData {
  id: number;
  documentNo: string;
  title: string;
  currentStatus: string;
  nextStatus: string | null;
  isCompleted: boolean;
}

export function ScanModal({ open, onOpenChange, documentNo }: ScanModalProps) {
  const { t } = useTranslation();
  const [document, setDocument] = useState<DocumentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [remarks, setRemarks] = useState("");
  const [location, setLocation] = useState("");

  const [submittedData, setSubmittedData] = useState<{
    from: string;
    to: string;
    timestamp: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !documentNo) return;

    setLoading(true);
    setError("");
    setDocument(null);
    setSubmitted(false);
    setSubmittedData(null);
    setRemarks("");
    setLocation("");

    // Fetch using new tracking API
    fetch(`/api/tracking/${encodeURIComponent(documentNo)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Document not found");
        return res.json();
      })
      .then((data) => {
        setDocument(data);
      })
      .catch(() => {
        setError(t("tracker.scan.documentNotFound"));
      })
      .finally(() => setLoading(false));
  }, [open, documentNo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!document) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/tracking/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: documentNo,
          remarks: remarks || null,
          location: location || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || t("tracker.scan.processFailed"));
        return;
      }

      const data = await res.json();
      setSubmittedData({
        from: data.log.fromStatus,
        to: data.log.toStatus,
        timestamp: data.log.timestamp,
      });
      setSubmitted(true);
    } catch {
      setError(t("tracker.scan.processFailedTryAgain"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  const handleLogAnother = () => {
    // Reset for another scan - in real usage, this might need to clear documentNo from parent
    // But here we rely on parent to pass new documentNo
    handleClose();
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div>
            <DialogTitle className="">
              {t("tracker.scan.processDocument")}
            </DialogTitle>
            <DialogDescription>
              {t("tracker.scan.actionFor", { documentNo })}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {loading && (
            <div className="space-y-4 py-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {error && !loading && (
            <div className="text-center py-8">
              <AlertCircle className="h-10 w-10 mx-auto text-red-400" />
              <h3 className="text-lg font-semibold mt-3">
                {t("common.unexpectedError")}
              </h3>
              <p className="text-sm text-gray-500 mt-1">{error}</p>
              <Button variant="outline" className="mt-4" onClick={handleClose}>
                {t("tracker.actions.close")}
              </Button>
            </div>
          )}

          {submitted && submittedData && (
            <div className="text-center py-8">
              <CheckCircle2 className="h-12 w-12 mx-auto text-green-500" />
              <h3 className="text-xl font-bold mt-4">
                {t("tracker.scan.moveSuccessful")}
              </h3>
              <div className="mt-4 text-center text-sm space-y-1 bg-muted p-4 rounded-lg">
                <div className="flex items-center justify-center gap-2 text-lg font-medium">
                  <span>{submittedData.from}</span>
                  <ArrowRight className="h-4 w-4" />
                  <span>{submittedData.to}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {new Date(submittedData.timestamp).toLocaleString()}
                </p>
              </div>
              <div className="mt-6 space-y-2">
                <Button className="w-full" onClick={handleClose}>
                  {t("tracker.actions.done")}
                </Button>
              </div>
            </div>
          )}

          {document && !submitted && !loading && (
            <>
              {/* Document Info */}
              <div className="bg-muted/40 p-4 rounded-lg border">
                <h4 className="font-semibold">{document.title}</h4>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline">
                    {t("tracker.scan.currentStatus", {
                      status: document.currentStatus,
                    })}
                  </Badge>
                  {document.isCompleted ? (
                    <Badge variant="default" className="bg-green-600">
                      {t("tracker.scan.completed")}
                    </Badge>
                  ) : (
                    document.nextStatus && (
                      <>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        <Badge variant="default">
                          {t("tracker.scan.nextStatus", {
                            status: document.nextStatus,
                          })}
                        </Badge>
                      </>
                    )
                  )}
                </div>
              </div>

              {document.isCompleted ? (
                <div className="text-center py-4">
                  <p className="text-muted-foreground">
                    {t("tracker.scan.workflowComplete")}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4"
                    onClick={handleClose}
                  >
                    {t("tracker.actions.close")}
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Location */}
                  <div className="space-y-2">
                    <Label htmlFor="location" className="text-sm font-medium">
                      {t("tracker.scan.currentLocationOptional")}
                    </Label>
                    <div className="relative">
                      <MapPin className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="location"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder={t("tracker.scan.locationPlaceholder")}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  {/* Remarks */}
                  <div className="space-y-2">
                    <Label htmlFor="remarks" className="text-sm font-medium">
                      {t("tracker.columns.remarks")}
                    </Label>
                    <Textarea
                      id="remarks"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder={t("tracker.scan.remarksPlaceholder")}
                      rows={3}
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={handleClose}
                    >
                      {t("tracker.actions.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      className="flex-1"
                      disabled={submitting}
                    >
                      {submitting && (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      )}
                      {t("tracker.scan.processMove")}
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
