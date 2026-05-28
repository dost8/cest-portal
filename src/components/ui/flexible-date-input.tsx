"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Precision = "date" | "month" | "text";

interface FlexibleDateInputProps {
  id?: string;
  value?: string | null;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

/**
 * Detects the precision of a date string.
 *  - "YYYY-MM-DD" → "date"
 *  - "YYYY-MM"    → "month"
 *  - anything else (e.g., "Complied", "28 2026") → "text"
 */
function detectPrecision(value: string | null | undefined): Precision {
  if (!value) return "date";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
  if (/^\d{4}-\d{2}$/.test(value)) return "month";
  return "text";
}

const PRECISION_LABELS: Record<Precision, string> = {
  date: "Full Date",
  month: "Month",
  text: "Text",
};

/**
 * When the user switches precision try to keep as much info as possible.
 *  date   → month : strip the day part
 *  month  → date  : append "-01"
 *  * → text      : clear (can't reliably convert)
 *  text → *      : clear
 */
function convertValue(from: Precision, to: Precision, value: string): string {
  if (from === to) return value;
  if (to === "text") return value; // keep raw text when switching to text
  if (from === "text") return ""; // clear when leaving text mode
  if (from === "date" && to === "month") return value.slice(0, 7); // "2026-01-12" → "2026-01"
  if (from === "month" && to === "date") return value + "-01"; // "2026-01" → "2026-01-01"
  return "";
}

export function FlexibleDateInput({
  id,
  value,
  onChange,
  className,
  placeholder,
}: FlexibleDateInputProps) {
  const precision = detectPrecision(value);

  const handlePrecisionChange = (next: Precision) => {
    const converted = convertValue(precision, next, value ?? "");
    onChange(converted);
  };

  return (
    <div className={cn("space-y-1", className)}>
      {/* Precision toggle */}
      <div className="flex gap-1">
        {(["date", "month", "text"] as Precision[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => handlePrecisionChange(p)}
            className={cn(
              "px-2 py-0.5 text-xs rounded border transition-colors",
              precision === p
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-input hover:border-foreground",
            )}
          >
            {PRECISION_LABELS[p]}
          </button>
        ))}
      </div>

      {/* Input */}
      {precision === "date" && (
        <Input
          id={id}
          type="date"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {precision === "month" && (
        <Input
          id={id}
          type="month"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {precision === "text" && (
        <Input
          id={id}
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder ?? "Enter the status or date"}
        />
      )}
    </div>
  );
}
