"use client";

import * as React from "react";
import { FileText, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FileUploadFieldProps
  extends Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> {
  buttonLabel?: string;
  clearLabel?: string;
  description?: React.ReactNode;
  emptyLabel?: string;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  onClear?: () => void;
  selectedFiles?: File[];
}

const FileUploadField = React.forwardRef<
  HTMLInputElement,
  FileUploadFieldProps
>(
  (
    {
      accept,
      buttonLabel,
      className,
      clearLabel = "Clear",
      description,
      disabled,
      emptyLabel,
      id,
      multiple,
      onChange,
      onClear,
      selectedFiles = [],
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const innerRef = React.useRef<HTMLInputElement | null>(null);

    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

    const fileCount = selectedFiles.length;
    const resolvedButtonLabel =
      buttonLabel ?? (multiple ? "Choose files" : "Choose file");
    const resolvedEmptyLabel =
      emptyLabel ??
      (multiple ? "No files selected yet" : "No file selected yet");

    const handleClear = () => {
      if (innerRef.current) {
        innerRef.current.value = "";
      }
      onClear?.();
    };

    return (
      <div className={cn("space-y-2", className)}>
        <input
          {...props}
          ref={(node) => {
            innerRef.current = node;
            if (typeof ref === "function") {
              ref(node);
            }
          }}
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={onChange}
          className="sr-only"
        />
        <div
          className={cn(
            "w-full max-w-full overflow-hidden rounded-md border border-border bg-background p-3 transition-colors",
            disabled && "cursor-not-allowed opacity-60",
          )}
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 truncate">
                    {fileCount > 0
                      ? `${fileCount} file${fileCount === 1 ? "" : "s"} selected`
                      : resolvedEmptyLabel}
                  </span>
                </div>
                {description ? (
                  <div className="text-xs leading-5 text-muted-foreground">
                    {description}
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => innerRef.current?.click()}
                  className="h-8 gap-2"
                >
                  <Upload className="h-4 w-4" />
                  {resolvedButtonLabel}
                </Button>
                {fileCount > 0 && onClear ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    onClick={handleClear}
                    className="h-8 gap-2"
                  >
                    <X className="h-4 w-4" />
                    {clearLabel}
                  </Button>
                ) : null}
              </div>
            </div>

            {fileCount > 0 ? (
              <div className="space-y-1.5 border-t pt-2">
                {selectedFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${file.size}-${index}`}
                    className="flex min-w-0 items-center gap-2 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  },
);

FileUploadField.displayName = "FileUploadField";

export { FileUploadField };
