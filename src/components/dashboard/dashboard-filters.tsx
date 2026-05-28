"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, RotateCcw } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

interface DashboardFiltersProps {
  onFiltersChange: (filters: {
    search?: string;
    startDate?: Date;
    endDate?: Date;
    province?: string;
    year?: number;
  }) => void;
  availableProvinces: string[];
  availableYears: number[];
  provinceLabels: Record<string, string>;
  allowProvinceFilter?: boolean;
}

export function DashboardFilters({
  onFiltersChange,
  availableProvinces,
  availableYears,
  provinceLabels,
  allowProvinceFilter = true,
}: DashboardFiltersProps) {
  const { t } = useTranslation();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [startDate, setStartDate] = useState<string>(
    searchParams.get("startDate") || "",
  );
  const [endDate, setEndDate] = useState<string>(
    searchParams.get("endDate") || "",
  );
  const [selectedProvince, setSelectedProvince] = useState<string>(
    searchParams.get("province") || "all",
  );
  const [selectedYear, setSelectedYear] = useState<string>(
    searchParams.get("year") || "all",
  );

  const applyFilters = () => {
    onFiltersChange({
      search: search || undefined,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      province: selectedProvince === "all" ? undefined : selectedProvince,
      year:
        selectedYear === "all" ? undefined : Number.parseInt(selectedYear, 10),
    });
  };

  const resetFilters = () => {
    setSearch("");
    setStartDate("");
    setEndDate("");
    setSelectedProvince("all");
    setSelectedYear("all");
    onFiltersChange({});
  };

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader>
        <CardTitle className="text-lg">
          {t("dashboard.filters.title")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div
          className={`grid min-w-0 grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 ${allowProvinceFilter ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
        >
          <div className="min-w-0 space-y-2">
            <Label htmlFor="search">
              {t("dashboard.filters.searchProjects")}
            </Label>
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="search"
                placeholder={t("dashboard.filters.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>

          {allowProvinceFilter && (
            <div className="min-w-0 space-y-2">
              <Label htmlFor="province">{t("projects.province")}</Label>
              <Select
                value={selectedProvince}
                onValueChange={setSelectedProvince}
              >
                <SelectTrigger id="province">
                  <SelectValue
                    placeholder={t("dashboard.filters.filterByProvince")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dashboard.filters.allProvinces")}
                  </SelectItem>
                  {availableProvinces.map((province) => (
                    <SelectItem key={province} value={province}>
                      {provinceLabels[province] || province}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="min-w-0 space-y-2">
            <Label htmlFor="year">{t("dashboard.filters.year")}</Label>
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger id="year">
                <SelectValue
                  placeholder={t("dashboard.filters.filterByYear")}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("dashboard.filters.allYears")}
                </SelectItem>
                {availableYears.map((year) => (
                  <SelectItem key={year} value={year.toString()}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-2">
            <Label>{t("dashboard.filters.dateRange")}</Label>
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                placeholder={t("dashboard.filters.startDate")}
              />
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder={t("dashboard.filters.endDate")}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 grid min-w-0 grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Button onClick={applyFilters} className="flex items-center gap-2">
            <Search className="h-4 w-4" />
            {t("dashboard.filters.apply")}
          </Button>
          <Button
            variant="outline"
            onClick={resetFilters}
            className="flex items-center gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            {t("budget.filters.reset")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
