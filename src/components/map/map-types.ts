import type { StyleSpecification } from "maplibre-gl";

/* ─── Types ─────────────────────────────────────────────────── */

export interface MapProject {
  id: string;
  cestCode: string;
  title: string;
  province: string;
  municipality: string | null;
  barangay: string | null;
  year: number;
  projectLeader: string;
  status: string;
  technologyDeployed: string[];
  dostFunding: number;
  latitude: number | null;
  longitude: number | null;
  noOfIndividualBeneficiaries: number | null;
  fundSource: string;
  implementingAgency: string;
  cestEntryPoints: string[];
  cestHealth: boolean;
  cestEconomic: boolean;
  cestDrrm: boolean;
  cestEnvironmental: boolean;
  cestHrd: boolean;
  geoReviewStatus: GeoReviewStatus;
  geoReviewedAt: string | null;
  geoReviewedBy: string | null;
  geoReviewNotes: string | null;
}

/** Extended project type used when showing approximate location markers */
export interface MapProjectWithApprox extends MapProject {
  _approxLat?: number | null;
  _approxLng?: number | null;
}

export type ProvinceHeatMetric =
  | "projects"
  | "funding"
  | "beneficiaries"
  | "ongoing";

export type GeoReviewStatus =
  | "UNREVIEWED"
  | "VERIFIED"
  | "NEEDS_REVIEW"
  | "REJECTED";

export const GEO_REVIEW_STATUS_OPTIONS: {
  value: GeoReviewStatus;
  label: string;
}[] = [
  { value: "UNREVIEWED", label: "Unreviewed" },
  { value: "VERIFIED", label: "Verified" },
  { value: "NEEDS_REVIEW", label: "Needs Review" },
  { value: "REJECTED", label: "Rejected" },
];

export const PROVINCE_HEAT_METRICS: {
  value: ProvinceHeatMetric;
  label: string;
}[] = [
  { value: "projects", label: "Projects" },
  { value: "funding", label: "Funding" },
  { value: "beneficiaries", label: "Beneficiaries" },
  { value: "ongoing", label: "Ongoing" },
];

export interface VisibleMapProject extends MapProjectWithApprox {
  _displayLat: number;
  _displayLng: number;
  _isApprox?: boolean;
}

export interface MapClientProps {
  projects: MapProject[];
  canEditGeo: boolean;
  canExportGeo: boolean;
  role: string;
  onRefreshProjects?: () => Promise<void> | void;
  initialCenter?: {
    latitude: number;
    longitude: number;
  };
}

export const ENTRY_POINT_OPTIONS = [
  { key: "cestHealth" as const, label: "Health" },
  { key: "cestEconomic" as const, label: "Economic Development" },
  { key: "cestDrrm" as const, label: "DRRM" },
  { key: "cestEnvironmental" as const, label: "Environmental Protection" },
  { key: "cestHrd" as const, label: "HRD" },
] as const;

export type EntryPointKey = (typeof ENTRY_POINT_OPTIONS)[number]["key"];

/** Type-safe entry point check */
export function hasEntryPoint(
  project: MapProject,
  key: EntryPointKey,
): boolean {
  return project[key];
}

/* ─── Map Styles (free raster tile sources — no API key) ───── */

export const MAP_STYLES: Record<string, StyleSpecification> = {
  street: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "&copy; OpenStreetMap contributors",
      },
    },
    layers: [{ id: "osm", type: "raster", source: "osm" }],
  },
  satellite: {
    version: 8,
    sources: {
      esri: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "&copy; Esri",
      },
    },
    layers: [{ id: "esri", type: "raster", source: "esri" }],
  },
  terrain: {
    version: 8,
    sources: {
      topo: {
        type: "raster",
        tiles: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "&copy; OpenTopoMap",
      },
    },
    layers: [{ id: "topo", type: "raster", source: "topo" }],
  },
};

/* ─── Coordinate utilities ──────────────────────────────────── */

/** Convert lat/lng to DMS string */
function toDMS(coord: number, isLng: boolean): string {
  const abs = Math.abs(coord);
  const degrees = Math.floor(abs);
  const minutes = Math.floor((abs - degrees) * 60);
  const seconds = ((abs - degrees - minutes / 60) * 3600).toFixed(2);
  const dir = isLng ? (coord >= 0 ? "E" : "W") : coord >= 0 ? "N" : "S";
  return `${degrees}°${minutes}'${seconds}"${dir}`;
}

export function formatCoordinate(
  lat: number,
  lng: number,
  format: string,
): string {
  switch (format) {
    case "dms":
      return `${toDMS(lat, false)}, ${toDMS(lng, true)}`;
    default:
      return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  }
}

export interface CoordinateValidation {
  isValid: boolean;
  warnings: string[];
  errors: string[];
}

export function validateCoordinates(
  lat: number,
  lng: number,
): CoordinateValidation {
  const validation: CoordinateValidation = {
    isValid: true,
    warnings: [],
    errors: [],
  };
  if (lat < 5 || lat > 20)
    validation.warnings.push("Latitude appears outside Philippines range");
  if (lng < 115 || lng > 130)
    validation.warnings.push("Longitude appears outside Philippines range");
  if (lat < -90 || lat > 90) {
    validation.isValid = false;
    validation.errors.push("Invalid latitude range");
  }
  if (lng < -180 || lng > 180) {
    validation.isValid = false;
    validation.errors.push("Invalid longitude range");
  }
  return validation;
}

/* ─── GeoJSON cache ─────────────────────────────────────────── */

let geoJsonCache: GeoJSON.FeatureCollection | null = null;
let geoJsonPromise: Promise<GeoJSON.FeatureCollection> | null = null;

/**
 * Fetches and caches the Eastern Visayas GeoJSON boundary.
 * Module-level cache ensures it's only fetched once across re-renders.
 */
export async function fetchGeoJson(): Promise<GeoJSON.FeatureCollection | null> {
  if (geoJsonCache) return geoJsonCache;
  if (geoJsonPromise) return geoJsonPromise;

  geoJsonPromise = fetch("/eastern-visayas.geojson")
    .then((r) => r.json())
    .then((data: GeoJSON.FeatureCollection) => {
      geoJsonCache = data;
      return data;
    })
    .catch(() => null as any);

  return geoJsonPromise;
}
