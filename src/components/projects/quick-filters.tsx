"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import {
  Clock,
  AlertTriangle,
  CheckCircle,
  MapPin,
  FileText,
  Users,
  TrendingUp,
  Calendar,
} from "lucide-react";

interface QuickFilter {
  id: string;
  label: string;
  icon: any;
  color: string;
  description: string;
  filters: Record<string, string>;
}

interface QuickFiltersProps {
  onFilterApply: (filters: Record<string, string>) => void;
  activeFilters: Record<string, string>;
  role: string;
  userProvince?: string;
}

export function QuickFilters({
  onFilterApply,
  activeFilters,
  role,
  userProvince,
}: QuickFiltersProps) {
  const { t } = useTranslation();
  const baseFilters: QuickFilter[] = [
    {
      id: "my-projects",
      label: t("projects.quick.myProjects"),
      icon: Users,
      color: "bg-blue-100 text-blue-800",
      description: t("projects.quick.myProjectsDescription"),
      filters: {},
    },
    {
      id: "overdue-reports",
      label: t("projects.quick.overdueReports"),
      icon: Clock,
      color: "bg-red-100 text-red-800",
      description: t("projects.quick.overdueReportsDescription"),
      filters: {
        status: "ONGOING",
        customFilter: "overdue_reports",
      },
    },
    {
      id: "missing-geo",
      label: t("projects.quick.missingGeo"),
      icon: MapPin,
      color: "bg-orange-100 text-orange-800",
      description: t("projects.quick.missingGeoDescription"),
      filters: {
        customFilter: "missing_geo",
      },
    },
    {
      id: "due-liquidation",
      label: t("projects.quick.dueForLiquidation"),
      icon: AlertTriangle,
      color: "bg-yellow-100 text-yellow-800",
      description: t("projects.quick.dueForLiquidationDescription"),
      filters: {
        liquidationStatus: "FOR_LIQUIDATION",
      },
    },
    {
      id: "completed",
      label: t("projects.quick.completedProjects"),
      icon: CheckCircle,
      color: "bg-green-100 text-green-800",
      description: t("projects.quick.completedProjectsDescription"),
      filters: {
        status: "COMPLETED",
      },
    },
    {
      id: "this-year",
      label: t("projects.quick.thisYear"),
      icon: Calendar,
      color: "bg-purple-100 text-purple-800",
      description: t("projects.quick.thisYearDescription", {
        year: new Date().getFullYear(),
      }),
      filters: {
        year: new Date().getFullYear().toString(),
      },
    },
    {
      id: "drafts",
      label: t("projects.quick.draftProjects"),
      icon: FileText,
      color: "bg-gray-100 text-gray-800",
      description: t("projects.quick.draftProjectsDescription"),
      filters: {
        customFilter: "drafts",
      },
    },
    {
      id: "high-impact",
      label: t("projects.quick.highImpact"),
      icon: TrendingUp,
      color: "bg-indigo-100 text-indigo-800",
      description: t("projects.quick.highImpactDescription"),
      filters: {
        customFilter: "high_impact",
      },
    },
  ];

  // Add role-specific filters
  if (role === "COORDINATOR" && userProvince) {
    baseFilters.unshift({
      id: "my-province",
      label: t("projects.quick.provinceProjects", { province: userProvince }),
      icon: MapPin,
      color: "bg-teal-100 text-teal-800",
      description: t("projects.quick.provinceProjectsDescription", {
        province: userProvince,
      }),
      filters: {
        province: userProvince,
      },
    });
  }

  const handleFilterClick = (filter: QuickFilter) => {
    // Clear existing filters first
    const newFilters = { ...filter.filters };

    // Add role-based filtering for "My Projects"
    if (filter.id === "my-projects" && role === "PROJECT_LEADER") {
      newFilters.customFilter = "my_projects";
    }

    onFilterApply(newFilters);
  };

  const isFilterActive = (filter: QuickFilter) => {
    const filterKeys = Object.keys(filter.filters);
    if (filterKeys.length === 0) return false;

    return filterKeys.every((key) => {
      const filterValue = filter.filters[key];
      const activeValue = activeFilters[key];
      return filterValue === activeValue;
    });
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium">{t("projects.quick.title")}</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterApply({})}
            className="text-xs"
          >
            {t("projects.quick.clearAll")}
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {baseFilters.map((filter) => {
            const Icon = filter.icon;
            const isActive = isFilterActive(filter);

            return (
              <Button
                key={filter.id}
                variant={isActive ? "default" : "outline"}
                size="sm"
                onClick={() => handleFilterClick(filter)}
                className={cn(
                  "h-auto p-3 flex flex-col items-center gap-2 text-xs",
                  isActive && "ring-2 ring-primary ring-offset-2",
                )}
              >
                <div
                  className={cn(
                    "p-2 rounded-full",
                    isActive ? "bg-primary/10" : filter.color,
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-medium text-center">{filter.label}</span>
                <span className="text-xs opacity-70 text-center">
                  {filter.description}
                </span>
              </Button>
            );
          })}
        </div>

        {/* Active Filters Display */}
        {Object.keys(activeFilters).length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground">
                {t("projects.active")}:
              </span>
              {Object.entries(activeFilters).map(([key, value]) => (
                <Badge key={key} variant="secondary" className="text-xs">
                  {key}: {value}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
