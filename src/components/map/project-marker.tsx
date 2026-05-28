"use client";

import { memo } from "react";
import { Marker as MapMarker } from "react-map-gl/maplibre";
import type { MapProject } from "./map-types";
import {
  EntryPointIcon,
  getPrimaryEntryPoint,
  statusMarkerClass,
} from "./marker-style";

interface ProjectMarkerProps {
  project: MapProject;
  onClick: () => void;
}

export const ProjectMarker = memo(function ProjectMarker({
  project,
  onClick,
}: ProjectMarkerProps) {
  const entryPoint = getPrimaryEntryPoint(project);

  return (
    <MapMarker
      longitude={project.longitude!}
      latitude={project.latitude!}
      anchor="center"
      onClick={(e) => {
        e.originalEvent.stopPropagation();
        onClick();
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Project ${project.cestCode} - ${project.status} - ${entryPoint.label}`}
        title={`${project.cestCode} - ${project.status} - ${entryPoint.label}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[3px] border-white text-white shadow-md ${statusMarkerClass(project.status)}`}
      >
        <EntryPointIcon project={project} />
      </div>
    </MapMarker>
  );
});
