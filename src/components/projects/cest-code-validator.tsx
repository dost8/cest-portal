"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, AlertCircle, Loader2 } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";

interface CestCodeValidatorProps {
  value: string;
  onChange: (value: string) => void;
  excludeId?: string;
  disabled?: boolean;
  className?: string;
}

interface ValidationResult {
  valid: boolean;
  message: string;
  conflict?: {
    id: string;
    cestCode: string;
    title: string;
    province: string;
    year: number;
    status: string;
  };
}

export function CestCodeValidator({
  value,
  onChange,
  excludeId,
  disabled,
  className,
}: CestCodeValidatorProps) {
  const { t } = useTranslation();
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [debouncedValue, setDebouncedValue] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      if (value !== debouncedValue) {
        setDebouncedValue(value);
        if (value.trim()) {
          validateCestCode(value);
        } else {
          setValidation(null);
        }
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [value, debouncedValue]);

  const validateCestCode = async (code: string) => {
    setIsValidating(true);
    try {
      const response = await fetch("/api/projects/validate-cest-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cestCode: code.trim(),
          excludeId,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        setValidation(result);
      }
    } catch (error) {
      logger.error("Validation error:", error);
    } finally {
      setIsValidating(false);
    }
  };

  const getStatusIcon = () => {
    if (isValidating) {
      return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
    }

    if (!validation || !value.trim()) {
      return null;
    }

    if (validation.valid) {
      return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    } else {
      return <XCircle className="h-4 w-4 text-red-600" />;
    }
  };

  const getStatusColor = () => {
    if (!validation || !value.trim()) return "";
    return validation.valid
      ? "border-green-200 focus:border-green-400"
      : "border-red-200 focus:border-red-400";
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t("projects.cestCode.placeholder")}
          disabled={disabled}
          className={cn("pr-10", getStatusColor())}
        />
        <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
          {getStatusIcon()}
        </div>
      </div>

      {/* Validation Message */}
      {validation && value.trim() && (
        <div
          className={cn(
            "flex items-start gap-2 text-sm",
            validation.valid ? "text-green-600" : "text-red-600",
          )}
        >
          {validation.valid ? (
            <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          )}
          <span>{validation.message}</span>
        </div>
      )}

      {/* Conflict Information */}
      {validation?.conflict && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <span className="text-sm font-medium text-red-800">
              {t("projects.cestCode.alreadyExists")}
            </span>
          </div>
          <div className="space-y-1 text-sm text-red-700">
            <div>
              <strong>{t("projects.email.project")}:</strong>{" "}
              {validation.conflict.title}
            </div>
            <div className="flex items-center gap-2">
              <strong>{t("common.status")}:</strong>
              <Badge variant="outline" className="text-xs">
                {validation.conflict.status}
              </Badge>
              <span className="text-xs">
                • {validation.conflict.province} • {validation.conflict.year}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Format Help */}
      {!value && (
        <div className="text-xs text-muted-foreground">
          {t("projects.cestCode.formatHelp")}
        </div>
      )}
    </div>
  );
}
