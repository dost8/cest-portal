"use client";

import { memo } from "react";
import { Popup as MapPopup } from "react-map-gl/maplibre";
import { X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MapProject } from "./map-types";
import { EntryPointIcon } from "./marker-style";
import { useTranslation } from "@/hooks/use-translation";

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

interface ClusterPopupProps {
  longitude: number;
  latitude: number;
  projects: MapProject[];
  totalProjects: number;
  ongoingCount: number;
  onClose: () => void;
  onZoom: () => void;
  onSelectProject: (project: MapProject) => void;
}

export const ClusterPopup = memo(function ClusterPopup({
  longitude,
  latitude,
  projects,
  totalProjects,
  ongoingCount,
  onClose,
  onZoom,
  onSelectProject,
}: ClusterPopupProps) {
  const { t } = useTranslation();
  const shownProjects = projects.slice(0, 12);

  return (
    <MapPopup
      longitude={longitude}
      latitude={latitude}
      anchor="bottom"
      offset={[0, -16]}
      onClose={onClose}
      closeOnClick={false}
      closeButton={false}
      maxWidth="calc(100vw - 2rem)"
    >
      <div className="w-[min(320px,calc(100vw-3rem))] space-y-2 p-1">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">
              {t("map.clusteredProjects", { count: totalProjects })}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("map.ongoingInGroup", { count: ongoingCount })}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label={t("map.closeCluster")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-8 w-full"
          onClick={onZoom}
        >
          <ZoomIn className="h-3.5 w-3.5" />
          {t("map.zoomIntoCluster")}
        </Button>

        <div className="max-h-64 overflow-y-auto rounded-md border">
          {shownProjects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project)}
              className="flex w-full items-start gap-2 border-b px-2.5 py-2 text-left last:border-b-0 hover:bg-muted"
            >
              <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <EntryPointIcon project={project} className="h-3 w-3" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-primary">
                  {project.cestCode}
                </span>
                <span className="block truncate text-xs">
                  {stripHtml(project.title)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {project.municipality || t("profile.kpi.unknown")} -{" "}
                  {project.status}
                </span>
              </span>
            </button>
          ))}
        </div>

        {totalProjects > shownProjects.length && (
          <div className="text-xs text-muted-foreground">
            {t("map.showingFirstClusterProjects", {
              count: shownProjects.length,
            })}
          </div>
        )}
      </div>
    </MapPopup>
  );
});
