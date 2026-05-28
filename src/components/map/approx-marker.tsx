"use client";

import { memo } from "react";
import { Marker as MapMarker } from "react-map-gl/maplibre";
import type { MapProject } from "./map-types";
import {
  EntryPointIcon,
  getPrimaryEntryPoint,
  statusMarkerBorderClass,
  statusMarkerClass,
} from "./marker-style";

interface ApproxMarkerProps {
  project: MapProject;
  coords: { lat: number; lng: number };
  onClick: () => void;
}

export const ApproxMarker = memo(function ApproxMarker({
  project,
  coords,
  onClick,
}: ApproxMarkerProps) {
  const entryPoint = getPrimaryEntryPoint(project);

  return (
    <MapMarker
      longitude={coords.lng}
      latitude={coords.lat}
      anchor="center"
      onClick={(e) => {
        e.originalEvent.stopPropagation();
        onClick();
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Project ${project.cestCode} - ${project.status} - ${entryPoint.label} approximate location`}
        title={`${project.cestCode} - ${project.status} - ${entryPoint.label} (approx.)`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[3px] border-dashed text-white shadow-md ${statusMarkerClass(project.status)} ${statusMarkerBorderClass(project.status)}`}
      >
        <EntryPointIcon project={project} />
        <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-gray-300 bg-white text-[9px] font-bold text-gray-500">
          ~
        </span>
      </div>
    </MapMarker>
  );
});
