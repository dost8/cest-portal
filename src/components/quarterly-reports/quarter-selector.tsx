"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/hooks/use-translation";

interface QuarterOption {
  id: number;
  year: number;
  quarter: string;
  label: string;
}

interface QuarterSelectorProps {
  quarters: QuarterOption[];
  value: string;
  onChange: (value: string) => void;
}

export function QuarterSelector({
  quarters,
  value,
  onChange,
}: QuarterSelectorProps) {
  const { t } = useTranslation();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full sm:w-[300px]">
        <SelectValue placeholder={t("quarterly.chooseQuarter")} />
      </SelectTrigger>
      <SelectContent>
        {quarters.map((q) => (
          <SelectItem key={q.id} value={String(q.id)}>
            {q.quarter} {q.year} — {q.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
