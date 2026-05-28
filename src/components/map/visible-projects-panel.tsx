"use client";

import { memo } from "react";
import { MapPin } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GEO_REVIEW_STATUS_OPTIONS,
  PROVINCE_HEAT_METRICS,
  type ProvinceHeatMetric,
  type VisibleMapProject,
} from "./map-types";
import {
  EntryPointIcon,
  getPrimaryEntryPoint,
  statusMarkerBorderClass,
  statusMarkerClass,
} from "./marker-style";
import { useTranslation } from "@/hooks/use-translation";

const MAX_RENDERED_VISIBLE_PROJECTS = 250;

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

interface VisibleProjectsPanelProps {
  visibleProjects: VisibleMapProject[];
  totalFiltered: number;
  geoTaggedCount: number;
  approxCount: number;
  missingCount: number;
  heatMetric: ProvinceHeatMetric;
  onHeatMetricChange: (metric: ProvinceHeatMetric) => void;
  onSelectProject: (project: VisibleMapProject) => void;
}

export const VisibleProjectsPanel = memo(function VisibleProjectsPanel({
  visibleProjects,
  totalFiltered,
  geoTaggedCount,
  approxCount,
  missingCount,
  heatMetric,
  onHeatMetricChange,
  onSelectProject,
}: VisibleProjectsPanelProps) {
  const { t } = useTranslation();
  const shownProjects = visibleProjects.slice(0, MAX_RENDERED_VISIBLE_PROJECTS);
  const reviewCounts = GEO_REVIEW_STATUS_OPTIONS.map((status) => ({
    ...status,
    count: visibleProjects.filter(
      (project) => project.geoReviewStatus === status.value,
    ).length,
  }));

  return (
    <aside className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-white dark:bg-gray-900">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {t("map.projectsInView")}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("map.inViewOfFiltered", {
                count: visibleProjects.length,
                total: totalFiltered,
              })}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col border-t border-gray-200 dark:border-gray-700">
          <div className="grid grid-cols-3 gap-1 px-3 py-2 text-center text-[11px]">
            <div className="rounded-md bg-emerald-50 px-2 py-1 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <div className="font-semibold">{geoTaggedCount}</div>
              <div>{t("map.exact")}</div>
            </div>
            <div className="rounded-md bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              <div className="font-semibold">{approxCount}</div>
              <div>{t("map.approx")}</div>
            </div>
            <div className="rounded-md bg-red-50 px-2 py-1 text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <div className="font-semibold">{missingCount}</div>
              <div>{t("map.missing")}</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-3 pb-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("map.provinceHeat")}
            </span>
            <Select
              value={heatMetric}
              onValueChange={(value) =>
                onHeatMetricChange(value as ProvinceHeatMetric)
              }
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVINCE_HEAT_METRICS.map((metric) => (
                  <SelectItem key={metric.value} value={metric.value}>
                    {metric.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-4 gap-1 px-3 pb-2 text-center text-[10px]">
            {reviewCounts.map((status) => (
              <div
                key={status.value}
                className="rounded-md bg-muted px-1.5 py-1"
              >
                <div className="font-semibold">{status.count}</div>
                <div className="truncate text-muted-foreground">
                  {status.label}
                </div>
              </div>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto border-t border-gray-200 dark:border-gray-700">
            {visibleProjects.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">
                {t("map.noVisibleProjects")}
              </p>
            ) : (
              <>
                {shownProjects.map((project) => {
                  const entryPoint = getPrimaryEntryPoint(project);
                  return (
                    <button
                      key={`${project._isApprox ? "approx" : "exact"}-${project.id}`}
                      type="button"
                      onClick={() => onSelectProject(project)}
                      className="flex w-full gap-2 border-b border-gray-100 px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-gray-100 dark:border-gray-800 dark:hover:bg-gray-800"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 text-white shadow-sm ${project._isApprox ? `border-dashed ${statusMarkerBorderClass(project.status)}` : "border-solid border-white"} ${statusMarkerClass(project.status)}`}
                        title={entryPoint.label}
                      >
                        <EntryPointIcon project={project} className="h-3 w-3" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-primary">
                            {project.cestCode}
                          </span>
                          {project._isApprox && (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[10px] leading-none text-amber-700">
                              {t("map.approxLower")}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-foreground">
                          {stripHtml(project.title)}
                        </span>
                        <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                          <MapPin className="h-3 w-3 flex-shrink-0" />
                          {project.municipality ||
                            t("profile.kpi.unknown")} - {project.status}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {t("map.geo")}{" "}
                          {GEO_REVIEW_STATUS_OPTIONS.find(
                            (status) =>
                              status.value === project.geoReviewStatus,
                          )?.label ?? "Unreviewed"}
                        </span>
                      </span>
                    </button>
                  );
                })}
                {visibleProjects.length > shownProjects.length && (
                  <div className="px-3 py-3 text-xs text-muted-foreground">
                    {t("map.showingFirstProjects", {
                      count: shownProjects.length,
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
});
