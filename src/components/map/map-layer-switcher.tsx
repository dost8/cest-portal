"use client";

import { memo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

const LAYERS: { value: string; label: string }[] = [
  { value: "street", label: "Street" },
  { value: "satellite", label: "Satellite" },
  { value: "terrain", label: "Terrain" },
];

interface MapLayerSwitcherProps {
  mapLayer: string;
  onLayerChange: (layer: string) => void;
}

/** Collapsible map layer selector — matches MapLegend style, top-right corner */
export const MapLayerSwitcher = memo(function MapLayerSwitcher({
  mapLayer,
  onLayerChange,
}: MapLayerSwitcherProps) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="absolute right-2 top-2 z-10 max-w-[calc(100vw-1rem)] sm:right-4 sm:top-4">
      <div className="rounded-lg border border-gray-200 bg-white/95 shadow-lg backdrop-blur-sm dark:border-gray-700 dark:bg-gray-900/95">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-between w-full px-3 py-1.5 text-xs font-semibold"
          aria-expanded={!collapsed}
          aria-label={t("map.toggleLayer")}
        >
          <span className="truncate text-sm">{t("map.layers")}</span>
          {collapsed ? (
            <ChevronUp className="h-3.5 w-3.5 ml-2" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 ml-2" />
          )}
        </button>

        {!collapsed && (
          <div className="pb-2 space-y-0.5 border-t border-gray-200 dark:border-gray-700 pt-1.5">
            {LAYERS.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => onLayerChange(value)}
                className={`flex items-center gap-2 w-full px-3 py-1 text-xs transition-colors ${
                  mapLayer === value
                    ? "bg-primary/10 text-primary font-semibold"
                    : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300"
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full border-2 flex-shrink-0 ${
                    mapLayer === value
                      ? "border-primary bg-primary"
                      : "border-gray-400"
                  }`}
                />
                {t(`map.layer.${value}`) === `map.layer.${value}`
                  ? label
                  : t(`map.layer.${value}`)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
