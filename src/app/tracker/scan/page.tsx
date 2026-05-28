/** Scan Page Component */
"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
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
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FormSectionSkeleton,
  PageHeaderSkeleton,
} from "@/components/skeletons/skeleton-primitives";
import {
  CheckCircle2,
  Loader2,
  FileText,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertCircle,
} from "lucide-react";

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

interface DocumentInfo {
  id: number;
  documentNo: string;
  title: string;
}

function TrackerScanContent() {
  const searchParams = useSearchParams();
  const docNo = searchParams.get("doc") || "";

  const [document, setDocument] = useState<DocumentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [action, setAction] = useState<"Received" | "Released">("Received");
  const [name, setName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [remarks, setRemarks] = useState("");
  const [unitOffice, setUnitOffice] = useState("");
  const [unitOfficeOther, setUnitOfficeOther] = useState("");

  const [submittedData, setSubmittedData] = useState<{
    action: string;
    name: string;
    timestamp: string;
  } | null>(null);

  useEffect(() => {
    if (!docNo) {
      setError("No document number provided");
      setLoading(false);
      return;
    }

    fetch(`/api/tracker/log?doc=${encodeURIComponent(docNo)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Document not found");
        return res.json();
      })
      .then((data) => {
        setDocument(data.document);
      })
      .catch(() => {
        setError(
          "Document not found. Please check the QR code or document number.",
        );
      })
      .finally(() => setLoading(false));
  }, [docNo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    try {
      const finalUnit = unitOffice === "Other" ? unitOfficeOther : unitOffice;
      const res = await fetch("/api/tracker/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_no: docNo,
          action,
          name: name.trim(),
          contact_number: contactNumber || null,
          remarks: remarks || null,
          unit_office: finalUnit || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.message || "Failed to submit");
        return;
      }

      const data = await res.json();
      setSubmittedData({
        action: data.action,
        name: data.name,
        timestamp: data.timestamp,
      });
      setSubmitted(true);
    } catch {
      setError("Failed to submit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-md space-y-6">
          <PageHeaderSkeleton />
          <FormSectionSkeleton fields={5} />
        </div>
      </div>
    );
  }

  if (error && !document) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="h-12 w-12 mx-auto text-red-400" />
            <h2 className="text-lg font-semibold mt-4">Document Not Found</h2>
            <p className="text-sm text-gray-500 mt-2">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (submitted && submittedData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <CheckCircle2 className="h-14 w-14 mx-auto text-green-500" />
            <h2 className="text-xl font-bold mt-4">Successfully Logged!</h2>
            <div className="mt-4 space-y-2 text-sm">
              <p className="text-gray-500">Document</p>
              <p className="font-mono font-semibold">{docNo}</p>
              <p className="text-gray-500 mt-3">Action</p>
              <Badge
                className={
                  submittedData.action === "Received"
                    ? "bg-green-100 text-green-700"
                    : "bg-orange-100 text-orange-700"
                }
              >
                {submittedData.action}
              </Badge>
              <p className="text-gray-500 mt-3">By: {submittedData.name}</p>
            </div>
            <div className="mt-6 space-y-2">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setSubmitted(false);
                  setName("");
                  setContactNumber("");
                  setRemarks("");
                  setUnitOffice("");
                  setUnitOfficeOther("");
                }}
              >
                Log Another Action
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-md mx-auto space-y-4 pt-4">
        {/* DOST Header */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
              <FileText className="h-5 w-5 text-white" />
            </div>
          </div>
          <h1 className="text-lg font-bold text-gray-900">CEST File Tracker</h1>
          <p className="text-xs text-gray-500">
            Department of Science and Technology — Region VIII
          </p>
        </div>

        {/* Document Info */}
        {document && (
          <Card>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-mono font-semibold text-sm">
                    {document.documentNo}
                  </p>
                  <p className="text-sm text-gray-600 mt-0.5">
                    {document.title}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Action Form */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Log Document Action</CardTitle>
            <CardDescription className="text-xs">
              Confirm receipt or release of this document
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Action */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Action *</Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={action === "Received" ? "default" : "outline"}
                    className={`h-auto py-3 ${action === "Received" ? "bg-green-600 hover:bg-green-700" : ""}`}
                    onClick={() => setAction("Received")}
                  >
                    <ArrowDownCircle className="h-4 w-4 mr-2" />
                    Received
                  </Button>
                  <Button
                    type="button"
                    variant={action === "Released" ? "default" : "outline"}
                    className={`h-auto py-3 ${action === "Released" ? "bg-orange-600 hover:bg-orange-700" : ""}`}
                    onClick={() => setAction("Released")}
                  >
                    <ArrowUpCircle className="h-4 w-4 mr-2" />
                    Released
                  </Button>
                </div>
              </div>

              {/* Name */}
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">
                  Your Name *
                </Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>

              {/* Contact */}
              <div className="space-y-2">
                <Label htmlFor="contact" className="text-sm font-medium">
                  Contact Number
                </Label>
                <Input
                  id="contact"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Enter your contact number"
                />
              </div>

              {/* Unit/Office */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Unit/Office</Label>
                <Select value={unitOffice} onValueChange={setUnitOffice}>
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
                {unitOffice === "Other" && (
                  <Input
                    value={unitOfficeOther}
                    onChange={(e) => setUnitOfficeOther(e.target.value)}
                    placeholder="Enter the unit or office name"
                    className="mt-2"
                  />
                )}
              </div>

              {/* Remarks */}
              <div className="space-y-2">
                <Label htmlFor="remarks" className="text-sm font-medium">
                  Remarks
                </Label>
                <Textarea
                  id="remarks"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter remarks or notes"
                  rows={2}
                />
              </div>

              {error && <p className="text-sm text-red-500">{error}</p>}

              <Button
                type="submit"
                className="w-full h-12 text-base"
                disabled={submitting || !name.trim()}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : action === "Received" ? (
                  <ArrowDownCircle className="h-4 w-4 mr-2" />
                ) : (
                  <ArrowUpCircle className="h-4 w-4 mr-2" />
                )}
                Confirm {action}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function TrackerScanPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 px-4 py-8">
          <div className="mx-auto max-w-md space-y-6">
            <PageHeaderSkeleton />
            <FormSectionSkeleton fields={5} />
          </div>
        </div>
      }
    >
      <TrackerScanContent />
    </Suspense>
  );
}
