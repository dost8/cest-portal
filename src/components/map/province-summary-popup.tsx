"use client";

import { memo } from "react";
import { Popup as MapPopup } from "react-map-gl/maplibre";
import { X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { provinceLabels } from "@/lib/types";
import type { ProvinceHeatMetric } from "./map-types";
import { useTranslation } from "@/hooks/use-translation";

export interface ProvinceSummary {
  province: string;
  longitude: number;
  latitude: number;
  metric: ProvinceHeatMetric;
  projects: number;
  funding: number;
  beneficiaries: number;
  ongoing: number;
  exact: number;
  approximate: number;
  missing: number;
}

function formatMetric(summary: ProvinceSummary) {
  if (summary.metric === "funding") return formatCurrency(summary.funding);
  if (summary.metric === "beneficiaries") {
    return summary.beneficiaries.toLocaleString();
  }
  if (summary.metric === "ongoing") return summary.ongoing.toLocaleString();
  return summary.projects.toLocaleString();
}

export const ProvinceSummaryPopup = memo(function ProvinceSummaryPopup({
  summary,
  onClose,
  onZoom,
}: {
  summary: ProvinceSummary;
  onClose: () => void;
  onZoom: (province: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <MapPopup
      longitude={summary.longitude}
      latitude={summary.latitude}
      anchor="bottom"
      offset={[0, -8]}
      onClose={onClose}
      closeOnClick={false}
      closeButton={false}
      maxWidth="calc(100vw - 2rem)"
    >
      <div className="w-[min(300px,calc(100vw-3rem))] space-y-2 p-1">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">
              {provinceLabels[summary.province] ?? summary.province}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("map.heatValue", { value: formatMetric(summary) })}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label={t("map.closeProvinceSummary")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md bg-muted px-2 py-1.5">
            <div className="font-semibold">
              {summary.projects.toLocaleString()}
            </div>
            <div className="text-muted-foreground">{t("reports.projects")}</div>
          </div>
          <div className="rounded-md bg-muted px-2 py-1.5">
            <div className="font-semibold">
              {summary.ongoing.toLocaleString()}
            </div>
            <div className="text-muted-foreground">{t("reports.ongoing")}</div>
          </div>
          <div className="rounded-md bg-muted px-2 py-1.5">
            <div className="font-semibold">
              {summary.beneficiaries.toLocaleString()}
            </div>
            <div className="text-muted-foreground">
              {t("reports.beneficiaries")}
            </div>
          </div>
          <div className="rounded-md bg-muted px-2 py-1.5">
            <div className="font-semibold">
              {formatCurrency(summary.funding)}
            </div>
            <div className="text-muted-foreground">{t("reports.funding")}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1 text-center text-[11px] min-[360px]:grid-cols-3">
          <div className="flex-1 rounded-md bg-emerald-50 px-2 py-1 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {t("map.exactCount", { count: summary.exact })}
          </div>
          <div className="flex-1 rounded-md bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            {t("map.approxCount", { count: summary.approximate })}
          </div>
          <div className="flex-1 rounded-md bg-red-50 px-2 py-1 text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {t("map.missingCount", { count: summary.missing })}
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-8 w-full"
          onClick={() => onZoom(summary.province)}
        >
          <ZoomIn className="h-3.5 w-3.5" />
          {t("map.zoomToProvince")}
        </Button>
      </div>
    </MapPopup>
  );
});
