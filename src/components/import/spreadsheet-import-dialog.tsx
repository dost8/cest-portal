"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Label } from "@/components/ui/label";

interface SpreadsheetImportDialogProps {
  accept?: string;
  buttonClassName?: string;
  buttonLabel?: string;
  buttonSize?: ButtonProps["size"];
  buttonVariant?: ButtonProps["variant"];
  description: string;
  disabled?: boolean;
  footerNote?: string;
  importLabel?: string;
  onImport: (file: File) => Promise<void>;
  templateLabel?: string;
  templateUrl?: string;
  title: string;
}

export function SpreadsheetImportDialog({
  accept = ".csv,.xlsx",
  buttonClassName,
  buttonLabel = "Import Spreadsheet",
  buttonSize,
  buttonVariant = "outline",
  description,
  disabled = false,
  footerNote,
  importLabel = "Import Data",
  onImport,
  templateLabel = "Download Template",
  templateUrl,
  title,
}: SpreadsheetImportDialogProps) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    try {
      await onImport(file);
      setOpen(false);
      setFile(null);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setFile(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={buttonVariant}
          size={buttonSize}
          className={buttonClassName}
          disabled={disabled}
        >
          <Upload className="mr-2 h-4 w-4" />
          {buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Spreadsheet File</Label>
            <FileUploadField
              accept={accept}
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              onClear={() => setFile(null)}
              selectedFiles={file ? [file] : []}
              description="Accepted formats: .csv and .xlsx."
            />
            <p className="text-xs text-muted-foreground">{description}</p>
            <div className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
              <p>Accepted formats: `.csv` and `.xlsx`.</p>
              <p>
                Rows with validation issues are skipped and reported after
                import.
              </p>
              {footerNote ? <p>{footerNote}</p> : null}
            </div>
            {file ? (
              <p className="text-xs text-muted-foreground">
                Selected file:{" "}
                <span className="font-medium text-foreground">{file.name}</span>
              </p>
            ) : null}
          </div>
          <Button
            onClick={handleImport}
            disabled={importing || !file}
            className="w-full"
          >
            {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {importLabel}
          </Button>
          {templateUrl ? (
            <Button asChild variant="ghost" className="w-full">
              <a href={templateUrl} download>
                {templateLabel}
              </a>
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
