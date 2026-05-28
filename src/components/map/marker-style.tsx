"use client";

import {
  BriefcaseBusiness,
  GraduationCap,
  HeartPulse,
  Leaf,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import type { EntryPointKey, MapProject } from "./map-types";

interface EntryPointStyle {
  key: EntryPointKey;
  label: string;
  Icon: LucideIcon;
}

const ENTRY_POINT_STYLES: EntryPointStyle[] = [
  { key: "cestHealth", label: "Health", Icon: HeartPulse },
  { key: "cestEconomic", label: "Economic", Icon: BriefcaseBusiness },
  { key: "cestDrrm", label: "DRRM", Icon: ShieldAlert },
  { key: "cestEnvironmental", label: "Environmental", Icon: Leaf },
  { key: "cestHrd", label: "HRD", Icon: GraduationCap },
];

export function getPrimaryEntryPoint(project: MapProject): EntryPointStyle {
  return (
    ENTRY_POINT_STYLES.find((entryPoint) => project[entryPoint.key]) ??
    ENTRY_POINT_STYLES[0]
  );
}

export function EntryPointIcon({
  project,
  className = "h-3.5 w-3.5",
}: {
  project: MapProject;
  className?: string;
}) {
  const { Icon } = getPrimaryEntryPoint(project);
  return <Icon className={className} aria-hidden="true" />;
}

export function statusMarkerClass(status: string): string {
  switch (status) {
    case "ONGOING":
      return "bg-green-500";
    case "COMPLETED":
      return "bg-blue-500";
    case "SUSPENDED":
      return "bg-yellow-500";
    case "TERMINATED":
      return "bg-red-500";
    case "CLEARED":
      return "bg-teal-500";
    default:
      return "bg-slate-400";
  }
}

export function statusMarkerBorderClass(status: string): string {
  switch (status) {
    case "ONGOING":
      return "border-green-500";
    case "COMPLETED":
      return "border-blue-500";
    case "SUSPENDED":
      return "border-yellow-500";
    case "TERMINATED":
      return "border-red-500";
    case "CLEARED":
      return "border-teal-500";
    default:
      return "border-slate-400";
  }
}
