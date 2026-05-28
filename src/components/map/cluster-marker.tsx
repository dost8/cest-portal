"use client";

import { memo } from "react";
import { Marker as MapMarker } from "react-map-gl/maplibre";

interface ClusterMarkerProps {
  longitude: number;
  latitude: number;
  pointCount: number;
  hasOngoing: boolean;
  onClick: () => void;
}

export const ClusterMarker = memo(function ClusterMarker({
  longitude,
  latitude,
  pointCount,
  hasOngoing,
  onClick,
}: ClusterMarkerProps) {
  const sizeClass =
    pointCount >= 100
      ? "h-[52px] w-[52px] text-sm"
      : pointCount >= 10
        ? "h-11 w-11 text-[13px]"
        : "h-9 w-9 text-xs";
  const bgClass = hasOngoing ? "bg-green-500" : "bg-blue-500";

  return (
    <MapMarker
      longitude={longitude}
      latitude={latitude}
      anchor="center"
      onClick={(e) => {
        e.originalEvent.stopPropagation();
        onClick();
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Cluster of ${pointCount} projects`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={`relative flex cursor-pointer items-center justify-center rounded-full border-[3px] border-white font-bold text-white shadow-md ${sizeClass} ${bgClass}`}
      >
        {pointCount}
      </div>
    </MapMarker>
  );
});
