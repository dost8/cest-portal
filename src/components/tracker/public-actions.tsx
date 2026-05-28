"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  ArrowDownCircle,
  ArrowRightCircle,
  ArrowUpCircle,
  CheckCircle2,
  Loader2,
  PenSquare,
} from "lucide-react";

const UNIT_OFFICES = [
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

interface PublicActionsProps {
  documentNo: string;
  allowUpdate?: boolean;
  autoOpen?: boolean;
  updateToken?: string;
  onUpdated?: () => void;
}

type LogAction = "Received" | "Released" | "Forwarded";

export function PublicActions({
  documentNo,
  allowUpdate = false,
  autoOpen = false,
  updateToken,
  onUpdated,
}: PublicActionsProps) {
  const [open, setOpen] = useState(autoOpen);
  const [action, setAction] = useState<LogAction>("Received");
  const [name, setName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [unitOffice, setUnitOffice] = useState("");
  const [unitOfficeOther, setUnitOfficeOther] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (allowUpdate && autoOpen) setOpen(true);
  }, [allowUpdate, autoOpen]);

  const resetForm = () => {
    setAction("Received");
    setName("");
    setContactNumber("");
    setUnitOffice("");
    setUnitOfficeOther("");
    setRemarks("");
    setError("");
    setSubmitted(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) resetForm();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    const finalUnit =
      unitOffice === "Other" ? unitOfficeOther.trim() : unitOffice;
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (!finalUnit) {
      setError("Unit or office is required.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/tracker/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_no: documentNo,
          update_token: updateToken,
          action,
          name: name.trim(),
          contact_number: contactNumber.trim() || null,
          unit_office: finalUnit,
          remarks: remarks.trim() || null,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.message || "Failed to update this E-Logbook entry.");
        return;
      }

      setSubmitted(true);
      onUpdated?.();
    } catch {
      setError("Failed to update this E-Logbook entry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!allowUpdate) return null;

  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-2">
        <PenSquare className="h-4 w-4" />
        Update E-Logbook
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update E-Logbook Tracking</DialogTitle>
            <DialogDescription>
              Add the latest received, released, or forwarded action for{" "}
              {documentNo}.
            </DialogDescription>
          </DialogHeader>

          {submitted ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
              <h3 className="mt-4 text-lg font-semibold">E-Logbook updated</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                The E-Logbook tracking history will refresh with this entry.
              </p>
              <Button
                className="mt-6 w-full"
                onClick={() => handleOpenChange(false)}
              >
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Action *</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: "Received", icon: ArrowDownCircle },
                    { value: "Released", icon: ArrowUpCircle },
                    { value: "Forwarded", icon: ArrowRightCircle },
                  ].map(({ value, icon: Icon }) => (
                    <Button
                      key={value}
                      type="button"
                      variant={action === value ? "default" : "outline"}
                      className="h-16 flex-col gap-1 px-2 text-xs"
                      onClick={() => setAction(value as LogAction)}
                    >
                      <Icon className="h-4 w-4" />
                      {value}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="public-update-name">Your Name *</Label>
                <Input
                  id="public-update-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="public-update-contact">Contact Number</Label>
                <Input
                  id="public-update-contact"
                  value={contactNumber}
                  onChange={(event) => setContactNumber(event.target.value)}
                  placeholder="Enter your contact number"
                />
              </div>

              <div className="space-y-2">
                <Label>Unit/Office *</Label>
                <Select value={unitOffice} onValueChange={setUnitOffice}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a unit or office" />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_OFFICES.map((unit) => (
                      <SelectItem key={unit} value={unit}>
                        {unit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {unitOffice === "Other" && (
                  <Input
                    value={unitOfficeOther}
                    onChange={(event) => setUnitOfficeOther(event.target.value)}
                    placeholder="Enter the unit or office name"
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="public-update-remarks">Remarks</Label>
                <Textarea
                  id="public-update-remarks"
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  placeholder="Enter notes about this action"
                  rows={3}
                />
              </div>

              {error && (
                <Badge
                  variant="destructive"
                  className="whitespace-normal text-left"
                >
                  {error}
                </Badge>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => handleOpenChange(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={submitting}>
                  {submitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Save
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
