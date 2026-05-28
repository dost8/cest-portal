"use client";

import { memo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { STATUS_COLORS } from "@/components/layout/ui-constants";
import { useTranslation } from "@/hooks/use-translation";
import { statusMarkerClass } from "./marker-style";

const statusIconColors: Record<string, string> = STATUS_COLORS;

/** Collapsible map legend overlay — avoids overlapping ScaleControl on mobile */
export const MapLegend = memo(function MapLegend() {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="absolute bottom-12 left-2 z-10 max-w-[calc(100vw-1rem)] sm:left-4">
      <div className="rounded-lg border border-gray-200 bg-white/95 shadow-lg backdrop-blur-sm dark:border-gray-700 dark:bg-gray-900/95">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-between w-full px-3 py-1.5 text-xs font-semibold"
          aria-expanded={!collapsed}
          aria-label={t("map.toggleLegend")}
        >
          <span className="text-sm truncate">{t("map.legend")}</span>
          {collapsed ? (
            <ChevronUp className="h-3.5 w-3.5 ml-2" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 ml-2" />
          )}
        </button>

        {!collapsed && (
          <div className="max-h-52 space-y-1.5 overflow-y-auto border-t border-gray-200 px-3 pb-2 pt-1.5 text-xs dark:border-gray-700">
            {Object.entries(statusIconColors).map(([status]) => (
              <div key={status} className="flex items-center gap-2">
                <div
                  className={`w-3 h-3 rounded-full border border-white shadow-sm flex-shrink-0 ${statusMarkerClass(status)}`}
                />
                <span className="truncate">{status}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1 border-t mt-1">
              <div className="w-3 h-3 rounded-full flex-shrink-0 border-2 border-dashed border-gray-400 bg-gray-400/20" />
              <span>{t("map.approxLocation")}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
