"use client";

import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  useDeferredValue,
  useSyncExternalStore,
} from "react";
import Map, {
  Marker as MapMarker,
  Source,
  Layer,
  NavigationControl,
  GeolocateControl,
  ScaleControl,
  FullscreenControl,
} from "react-map-gl/maplibre";
import type { MapRef, ViewStateChangeEvent } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import Supercluster from "supercluster";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { provinces, provinceLabels, projectStatuses } from "@/lib/types";
import {
  X,
  MapPin,
  Activity,
  FolderOpen,
  RotateCcw,
  Download,
  Play,
  Square,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
} from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { useTranslation } from "@/hooks/use-translation";

/* -- Sub-components ----------------------------------------- */
import {
  type MapClientProps,
  type MapProject,
  type MapProjectWithApprox,
  type ProvinceHeatMetric,
  type VisibleMapProject,
  type GeoReviewStatus,
  MAP_STYLES,
  ENTRY_POINT_OPTIONS,
  GEO_REVIEW_STATUS_OPTIONS,
  type EntryPointKey,
  hasEntryPoint,
  fetchGeoJson,
} from "./map-types";
import { getApproxCoords } from "./municipality-coords";
import { ClusterMarker } from "./cluster-marker";
import { ProjectMarker } from "./project-marker";
import { ApproxMarker } from "./approx-marker";
import { ProjectPopup } from "./project-popup";
import { MapLegend } from "./map-legend";
import { MapLayerSwitcher } from "./map-layer-switcher";
import { GeoTagModal } from "./geo-tag-modal";
import { MapErrorBoundary } from "./map-error-boundary";
import { SearchAutocomplete } from "./search-autocomplete";
import { VisibleProjectsPanel } from "./visible-projects-panel";
import { ClusterPopup } from "./cluster-popup";
import {
  ProvinceSummaryPopup,
  type ProvinceSummary,
} from "./province-summary-popup";

/* -- Debounce hook ------------------------------------------ */

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/* -- Stable map prop constants (defined outside component to guarantee reference stability) -- */
const ATTRIBUTION_CONTROL_OPTS = {};
const PROJECT_FOCUS_OFFSET: [number, number] = [0, 0];
const NEARBY_PROJECT_FOCUS_KM = 8;
const MAX_CLUSTER_POPUP_PROJECTS = 12;

type ProvinceHeatStats = Record<ProvinceHeatMetric, number> & {
  exact: number;
  approximate: number;
  missing: number;
};

interface ClusterPopupState {
  longitude: number;
  latitude: number;
  projects: MapProject[];
  clusterId: number;
  totalProjects: number;
  ongoingCount: number;
}

interface ProvinceLabelMarker {
  province: string;
  longitude: number;
  latitude: number;
  projects: number;
}

function createProvinceHeatStats(): ProvinceHeatStats {
  return {
    projects: 0,
    funding: 0,
    beneficiaries: 0,
    ongoing: 0,
    exact: 0,
    approximate: 0,
    missing: 0,
  };
}

function isWithinBounds(
  coords: { lat: number; lng: number },
  bounds: [number, number, number, number],
) {
  const [west, south, east, north] = bounds;
  return (
    coords.lng >= west &&
    coords.lng <= east &&
    coords.lat >= south &&
    coords.lat <= north
  );
}

function collectLngLats(value: unknown, points: [number, number][]) {
  if (!Array.isArray(value)) return;
  if (
    value.length >= 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  ) {
    points.push([value[0], value[1]]);
    return;
  }

  for (const item of value) {
    collectLngLats(item, points);
  }
}

function getFeatureBounds(feature: GeoJSON.Feature) {
  const points: [number, number][] = [];
  if (!feature.geometry || !("coordinates" in feature.geometry)) return null;
  collectLngLats(feature.geometry.coordinates, points);
  if (points.length === 0) return null;

  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ] as [[number, number], [number, number]];
}

function isProvinceHeatMetric(
  value: string | null,
): value is ProvinceHeatMetric {
  return (
    value === "projects" ||
    value === "funding" ||
    value === "beneficiaries" ||
    value === "ongoing"
  );
}

function isMapLayer(
  value: string | null,
): value is "street" | "satellite" | "terrain" {
  return value === "street" || value === "satellite" || value === "terrain";
}

function parseUrlNumber(value: string | null) {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function getDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
) {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const fromLat = toRadians(from.lat);
  const toLat = toRadians(to.lat);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(fromLat) *
      Math.cos(toLat) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);

  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/* -- Main inner component ----------------------------------- */

function MapClientInner({
  projects,
  canEditGeo,
  canExportGeo,
  role: _role,
  onRefreshProjects,
  initialCenter,
}: MapClientProps) {
  const mapRef = useRef<MapRef>(null);
  const currentYear = new Date().getFullYear();
  const { toast } = useToast();
  const { t } = useTranslation();

  /* viewport */
  const [viewState, setViewState] = useState({
    longitude: initialCenter?.longitude ?? 125.0,
    latitude: initialCenter?.latitude ?? 11.25,
    zoom: initialCenter ? 14 : 8,
  });

  /* reactive viewport bounds for supercluster culling */
  const [mapBounds, setMapBounds] = useState<[number, number, number, number]>([
    -180, -85, 180, 85,
  ]);

  /* search / filter state */
  const [searchText, setSearchText] = useState("");
  const [mapSearchText, setMapSearchText] = useState("");
  const [filterProvince, setFilterProvince] = useState("");
  const [filterMunicipality, setFilterMunicipality] = useState("");
  const [filterFundSource, setFilterFundSource] = useState("");
  const [filterEntryPoint, setFilterEntryPoint] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterGeoReviewStatus, setFilterGeoReviewStatus] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [selectedEntryPoints, setSelectedEntryPoints] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);

  /* geo-tag state */
  const [clickedPos, setClickedPos] = useState<[number, number] | null>(null);
  const [geoModal, setGeoModal] = useState(false);
  const [geoAddress, setGeoAddress] = useState("");
  const [geoMunicipality, setGeoMunicipality] = useState("");
  const [geoBarangay, setGeoBarangay] = useState("");

  /* GeoJSON boundary */
  const [geoJsonData, setGeoJsonData] =
    useState<GeoJSON.FeatureCollection | null>(null);

  /* map controls */
  const [mapLayer, setMapLayer] = useState<"street" | "satellite" | "terrain">(
    "satellite",
  );
  const [provinceHeatMetric, setProvinceHeatMetric] =
    useState<ProvinceHeatMetric>("projects");

  /* filters panel */
  const [filtersOpen, setFiltersOpen] = useState(false);

  /* timeline animation */
  const [isAnimating, setIsAnimating] = useState(false);
  const [animationYear, setAnimationYear] = useState(currentYear);
  const [animationSpeed, setAnimationSpeed] = useState(1000);

  /* popup */
  const [popupProject, setPopupProject] = useState<MapProjectWithApprox | null>(
    null,
  );
  const [clusterPopup, setClusterPopup] = useState<ClusterPopupState | null>(
    null,
  );
  const [provinceSummary, setProvinceSummary] =
    useState<ProvinceSummary | null>(null);
  const [hoveredProvince, setHoveredProvince] = useState<string | null>(null);
  const [reviewSavingProjectId, setReviewSavingProjectId] = useState<
    string | null
  >(null);

  /* map loading state */
  const [mapLoaded, setMapLoaded] = useState(false);
  const [urlStateReady, setUrlStateReady] = useState(false);

  /* debounce zoom for supercluster perf */
  const debouncedZoom = useDebouncedValue(viewState.zoom, 150);
  const deferredSearchText = useDeferredValue(searchText);

  /* -- Stable map style (memoized so MapLibre never sees a new object reference) */
  const currentMapStyle = useMemo(() => MAP_STYLES[mapLayer], [mapLayer]);

  const updateMapBounds = useCallback(() => {
    const b = mapRef.current?.getMap().getBounds();
    if (b) {
      setMapBounds([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    }
  }, []);

  /* -- Stable Map event callbacks (inline lambdas create new refs every render
        which forces react-map-gl to re-attach listeners, causing style diffs) */
  const handleMapLoad = useCallback(() => {
    setMapLoaded(true);
    requestAnimationFrame(updateMapBounds);
  }, [updateMapBounds]);
  // onIdle fires when all pending tile requests finish — reliable fallback for onLoad
  const handleMapIdle = useCallback(() => {
    setMapLoaded(true);
    updateMapBounds();
  }, [updateMapBounds]);
  const handleMapMove = useCallback(
    (e: ViewStateChangeEvent) => setViewState(e.viewState),
    [],
  );
  const handleMoveEnd = useCallback(() => {
    updateMapBounds();
  }, [updateMapBounds]);

  /* -- Reset loading overlay whenever the map layer switches,
        then guarantee it clears after 6 s even if onLoad/onIdle stall */
  useEffect(() => {
    if (mapLoaded) return undefined;
    const safety = setTimeout(() => setMapLoaded(true), 6000);
    return () => clearTimeout(safety);
  }, [mapLoaded]);

  /* -- Offline detection ------------------------------------- */
  useEffect(() => {
    const handleOnline = () => toast({ title: t("map.backOnline") });
    const handleOffline = () =>
      toast({ title: t("map.offline"), variant: "destructive" });
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [t, toast]);

  /* -- Hydrate filters/view from shareable URL state ---------- */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lat = parseUrlNumber(params.get("lat"));
    const lng = parseUrlNumber(params.get("lng"));
    const zoom = parseUrlNumber(params.get("zoom"));
    const search = params.get("search") ?? "";
    const province = params.get("province") ?? "";
    const municipality = params.get("municipality") ?? "";
    const fundSource = params.get("fundSource") ?? "";
    const entryPoint = params.get("entryPoint") ?? "";
    const status = params.get("status") ?? "";
    const geoReview = params.get("geoReview") ?? "";
    const from = params.get("yearFrom") ?? "";
    const to = params.get("yearTo") ?? "";
    const heat = params.get("heat");
    const layer = params.get("layer");

    if (lat != null && lng != null) {
      setViewState((current) => ({
        ...current,
        latitude: lat,
        longitude: lng,
        zoom: zoom ?? current.zoom,
      }));
    } else if (zoom != null) {
      setViewState((current) => ({ ...current, zoom }));
    }

    setSearchText(search);
    setMapSearchText(search);
    setFilterProvince(province);
    setFilterMunicipality(municipality);
    setFilterFundSource(fundSource);
    setFilterEntryPoint(entryPoint);
    setFilterStatus(status);
    setFilterGeoReviewStatus(geoReview);
    setYearFrom(from);
    setYearTo(to);

    if (isProvinceHeatMetric(heat)) {
      setProvinceHeatMetric(heat);
    }
    if (isMapLayer(layer)) {
      setMapLayer(layer);
    }

    setUrlStateReady(true);
  }, []);

  /* -- Keep current map/filter state shareable in the URL ----- */
  useEffect(() => {
    if (!urlStateReady) return undefined;

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      params.set("lat", viewState.latitude.toFixed(5));
      params.set("lng", viewState.longitude.toFixed(5));
      params.set("zoom", viewState.zoom.toFixed(2));
      if (searchText) params.set("search", searchText);
      if (filterProvince) params.set("province", filterProvince);
      if (filterMunicipality) params.set("municipality", filterMunicipality);
      if (filterFundSource) params.set("fundSource", filterFundSource);
      if (filterEntryPoint) params.set("entryPoint", filterEntryPoint);
      if (filterStatus) params.set("status", filterStatus);
      if (filterGeoReviewStatus) params.set("geoReview", filterGeoReviewStatus);
      if (yearFrom) params.set("yearFrom", yearFrom);
      if (yearTo) params.set("yearTo", yearTo);
      if (provinceHeatMetric !== "projects") {
        params.set("heat", provinceHeatMetric);
      }
      if (mapLayer !== "satellite") {
        params.set("layer", mapLayer);
      }

      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        query
          ? `${window.location.pathname}?${query}`
          : window.location.pathname,
      );
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    filterEntryPoint,
    filterFundSource,
    filterMunicipality,
    filterProvince,
    filterGeoReviewStatus,
    filterStatus,
    mapLayer,
    provinceHeatMetric,
    searchText,
    urlStateReady,
    viewState.latitude,
    viewState.longitude,
    viewState.zoom,
    yearFrom,
    yearTo,
  ]);

  /* -- Load GeoJSON boundary (module-level cache) ------------ */
  useEffect(() => {
    fetchGeoJson().then((data) => {
      if (data) setGeoJsonData(data);
    });
  }, []);

  /* -- Derived data ------------------------------------------ */
  const uniqueMunicipalities = useMemo(() => {
    const munis = projects
      .map((p) => p.municipality)
      .filter((m): m is string => !!m && m.trim() !== "");
    return Array.from(new Set(munis)).sort();
  }, [projects]);

  const uniqueFundSources = useMemo(() => {
    const sources = projects
      .map((p) => p.fundSource)
      .filter((s) => !!s && s.trim() !== "");
    return Array.from(new Set(sources)).sort();
  }, [projects]);

  const yearOptions = useMemo(() => {
    const years = projects.map((p) => p.year);
    const min = years.length > 0 ? Math.min(...years) : currentYear - 5;
    const max = years.length > 0 ? Math.max(...years) : currentYear;
    return Array.from({ length: max - min + 1 }, (_, i) => min + i);
  }, [projects, currentYear]);

  const minYear = yearOptions[0] ?? currentYear - 5;
  const maxYear = yearOptions[yearOptions.length - 1] ?? currentYear;

  useEffect(() => {
    setAnimationYear((year) => Math.min(Math.max(year, minYear), maxYear));
  }, [maxYear, minYear]);

  /* -- Timeline animation effect ----------------------------- */
  useEffect(() => {
    if (!isAnimating) return;
    const interval = setInterval(() => {
      setAnimationYear((prev) => {
        if (prev >= maxYear) {
          setIsAnimating(false);
          return minYear;
        }
        return Math.min(prev + 1, maxYear);
      });
    }, animationSpeed);
    return () => clearInterval(interval);
  }, [animationSpeed, isAnimating, maxYear, minYear]);

  const filtered = useMemo(() => {
    const q = deferredSearchText.toLowerCase().trim();
    return projects.filter((p) => {
      if (isAnimating && p.year !== animationYear) return false;
      if (
        q &&
        !p.cestCode.toLowerCase().includes(q) &&
        !p.title.toLowerCase().includes(q) &&
        !p.projectLeader.toLowerCase().includes(q) &&
        !(p.implementingAgency || "").toLowerCase().includes(q)
      )
        return false;
      if (filterProvince && p.province !== filterProvince) return false;
      if (filterMunicipality && p.municipality !== filterMunicipality)
        return false;
      if (filterFundSource && p.fundSource !== filterFundSource) return false;
      if (selectedEntryPoints.length > 0) {
        const hasEP = selectedEntryPoints.some((ep) =>
          hasEntryPoint(p, ep as EntryPointKey),
        );
        if (!hasEP) return false;
      }
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(p.status))
        return false;
      if (
        filterEntryPoint &&
        !hasEntryPoint(p, filterEntryPoint as EntryPointKey)
      )
        return false;
      if (filterStatus && p.status !== filterStatus) return false;
      if (filterGeoReviewStatus && p.geoReviewStatus !== filterGeoReviewStatus)
        return false;
      if (yearFrom && p.year < parseInt(yearFrom)) return false;
      if (yearTo && p.year > parseInt(yearTo)) return false;
      return true;
    });
  }, [
    projects,
    deferredSearchText,
    filterProvince,
    filterMunicipality,
    filterFundSource,
    filterEntryPoint,
    filterStatus,
    filterGeoReviewStatus,
    yearFrom,
    yearTo,
    selectedEntryPoints,
    selectedStatuses,
    isAnimating,
    animationYear,
  ]);

  const geoTagged = useMemo(
    () => filtered.filter((p) => p.latitude && p.longitude),
    [filtered],
  );

  /* -- Approx-location projects ------------------------------ */
  const approxProjects = useMemo(() => {
    return filtered
      .filter((p) => !p.latitude && !p.longitude)
      .map((p) => ({ project: p, coords: getApproxCoords(p.municipality) }))
      .filter(
        (
          item,
        ): item is {
          project: MapProject;
          coords: { lat: number; lng: number };
        } => item.coords !== null,
      );
  }, [filtered]);

  const visibleApproxProjects = useMemo(
    () =>
      approxProjects.filter(({ coords }) =>
        isWithinBounds({ lat: coords.lat, lng: coords.lng }, mapBounds),
      ),
    [approxProjects, mapBounds],
  );

  const missingCoordinateCount =
    filtered.length - geoTagged.length - approxProjects.length;

  const visibleProjects = useMemo<VisibleMapProject[]>(() => {
    const nextProjects: VisibleMapProject[] = [];

    for (const project of filtered) {
      let visibleProject: VisibleMapProject | null = null;

      if (project.latitude != null && project.longitude != null) {
        visibleProject = {
          ...project,
          _displayLat: project.latitude,
          _displayLng: project.longitude,
          _isApprox: false,
        };
      } else {
        const approxCoords = getApproxCoords(project.municipality);
        if (approxCoords) {
          visibleProject = {
            ...project,
            _approxLat: approxCoords.lat,
            _approxLng: approxCoords.lng,
            _displayLat: approxCoords.lat,
            _displayLng: approxCoords.lng,
            _isApprox: true,
          };
        }
      }

      if (
        visibleProject &&
        isWithinBounds(
          { lat: visibleProject._displayLat, lng: visibleProject._displayLng },
          mapBounds,
        )
      ) {
        nextProjects.push(visibleProject);
      }
    }

    return nextProjects.sort(
      (a, b) => Number(a._isApprox) - Number(b._isApprox),
    );
  }, [filtered, mapBounds]);

  const provinceHeatStats = useMemo(() => {
    const stats = new globalThis.Map<string, ProvinceHeatStats>();

    for (const project of filtered) {
      const province = project.province;
      if (!stats.has(province)) {
        stats.set(province, createProvinceHeatStats());
      }

      const provinceStats = stats.get(province)!;
      provinceStats.projects += 1;
      provinceStats.funding += project.dostFunding || 0;
      provinceStats.beneficiaries += project.noOfIndividualBeneficiaries || 0;
      if (project.status === "ONGOING") {
        provinceStats.ongoing += 1;
      }

      if (project.latitude != null && project.longitude != null) {
        provinceStats.exact += 1;
      } else if (getApproxCoords(project.municipality)) {
        provinceStats.approximate += 1;
      } else {
        provinceStats.missing += 1;
      }
    }

    return stats;
  }, [filtered]);

  const provinceHeatMax = useMemo(() => {
    return Math.max(
      1,
      ...Array.from(provinceHeatStats.values()).map(
        (stats) => stats[provinceHeatMetric],
      ),
    );
  }, [provinceHeatStats, provinceHeatMetric]);

  const enrichedGeoJsonData = useMemo(() => {
    if (!geoJsonData) return null;

    return {
      ...geoJsonData,
      features: geoJsonData.features.map((feature) => {
        const province = String(feature.properties?.province ?? "");
        const stats =
          provinceHeatStats.get(province) ?? createProvinceHeatStats();

        return {
          ...feature,
          properties: {
            ...feature.properties,
            heatValue: stats[provinceHeatMetric],
            heatProjects: stats.projects,
            heatFunding: stats.funding,
            heatBeneficiaries: stats.beneficiaries,
            heatOngoing: stats.ongoing,
            heatExact: stats.exact,
            heatApproximate: stats.approximate,
            heatMissing: stats.missing,
          },
        };
      }),
    };
  }, [geoJsonData, provinceHeatStats, provinceHeatMetric]);

  const buildProvinceSummary = useCallback(
    (
      province: string,
      longitude: number,
      latitude: number,
    ): ProvinceSummary => {
      const stats =
        provinceHeatStats.get(province) ?? createProvinceHeatStats();
      return {
        province,
        longitude,
        latitude,
        metric: provinceHeatMetric,
        projects: stats.projects,
        funding: stats.funding,
        beneficiaries: stats.beneficiaries,
        ongoing: stats.ongoing,
        exact: stats.exact,
        approximate: stats.approximate,
        missing: stats.missing,
      };
    },
    [provinceHeatMetric, provinceHeatStats],
  );

  const provinceLabelMarkers = useMemo<ProvinceLabelMarker[]>(() => {
    if (!geoJsonData) return [];

    return geoJsonData.features
      .map((feature) => {
        const province = String(feature.properties?.province ?? "");
        const bounds = getFeatureBounds(feature);
        if (!province || !bounds) return null;

        const [[west, south], [east, north]] = bounds;
        const stats =
          provinceHeatStats.get(province) ?? createProvinceHeatStats();
        return {
          province,
          longitude: (west + east) / 2,
          latitude: (south + north) / 2,
          projects: stats.projects,
        };
      })
      .filter((label): label is ProvinceLabelMarker => label !== null);
  }, [geoJsonData, provinceHeatStats]);

  const getProvinceFeatureAtPoint = useCallback((e: any) => {
    const map = mapRef.current?.getMap();
    if (!map) return null;
    const feature = map.queryRenderedFeatures(e.point, {
      layers: ["province-fill"],
    })[0];
    const province = feature?.properties?.province;
    return typeof province === "string"
      ? { feature: feature as GeoJSON.Feature, province }
      : null;
  }, []);

  const handleZoomToProvince = useCallback(
    (province: string) => {
      const feature = geoJsonData?.features.find(
        (item) => item.properties?.province === province,
      );
      const bounds = feature ? getFeatureBounds(feature) : null;
      if (!bounds) return;

      mapRef.current?.fitBounds(bounds, {
        padding: 56,
        duration: 900,
        easing: easeInOutCubic,
      });
    },
    [geoJsonData],
  );

  /* -- Supercluster for marker clustering -------------------- */
  const supercluster = useMemo(() => {
    const sc = new Supercluster<{
      project: MapProject;
      ongoingCount: number;
    }>({
      radius: 60,
      maxZoom: 16,
      map: (props) => ({
        ...props,
        ongoingCount: props.project.status === "ONGOING" ? 1 : 0,
      }),
      reduce: (accumulated, props) => {
        accumulated.ongoingCount += props.ongoingCount;
      },
    });
    sc.load(
      geoTagged.map((p) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [p.longitude!, p.latitude!],
        },
        properties: {
          project: p,
          ongoingCount: p.status === "ONGOING" ? 1 : 0,
        },
      })),
    );
    return sc;
  }, [geoTagged]);

  /* Use debounced zoom + reactive bounds to recalculate clusters on pan AND zoom */
  const clusters = useMemo(
    () => supercluster.getClusters(mapBounds, Math.floor(debouncedZoom)),
    [supercluster, debouncedZoom, mapBounds],
  );

  const activeFilterCount = [
    searchText,
    filterProvince,
    filterMunicipality,
    filterFundSource,
    filterEntryPoint,
    filterStatus,
    filterGeoReviewStatus,
    yearFrom,
    yearTo,
    ...(selectedEntryPoints.length > 0 ? ["multi-entry-points"] : []),
    ...(selectedStatuses.length > 0 ? ["multi-statuses"] : []),
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearchText("");
    setMapSearchText("");
    setFilterProvince("");
    setFilterMunicipality("");
    setFilterFundSource("");
    setFilterEntryPoint("");
    setFilterStatus("");
    setFilterGeoReviewStatus("");
    setYearFrom("");
    setYearTo("");
    setSelectedEntryPoints([]);
    setSelectedStatuses([]);
  };

  const loadPopupProjectDetails = useCallback(
    async (project: MapProjectWithApprox) => {
      try {
        const res = await fetch(
          `/api/map/projects/${encodeURIComponent(project.id)}`,
        );
        if (!res.ok) return;

        const data = await res.json();
        const detail = data?.project as MapProject | undefined;
        if (!detail) return;

        setPopupProject((current) => {
          if (!current || current.id !== project.id) return current;
          return {
            ...detail,
            _approxLat: current._approxLat,
            _approxLng: current._approxLng,
          };
        });
      } catch {
        // Keep the lightweight popup data when detail loading fails.
      }
    },
    [],
  );

  const showPopupProject = useCallback(
    (project: MapProjectWithApprox) => {
      setPopupProject(project);
      void loadPopupProjectDetails(project);
    },
    [loadPopupProjectDetails],
  );

  /* -- Shared focus behavior for project selection ----------- */
  const handleFlyToProject = useCallback(
    (project: MapProject) => {
      const hasExactCoords =
        project.latitude != null && project.longitude != null;
      let coords: { lat: number; lng: number } | null = null;
      if (project.latitude != null && project.longitude != null) {
        coords = { lat: project.latitude, lng: project.longitude };
      } else {
        coords = getApproxCoords(project.municipality);
      }

      if (!coords) {
        toast({
          title: t("map.noCoordinates"),
          description: t("map.noCoordinatesDescription", {
            code: project.cestCode,
          }),
        });
        return;
      }

      const nextZoom = hasExactCoords ? 14 : 12;
      const popupProject = hasExactCoords
        ? project
        : {
            ...project,
            _approxLat: coords.lat,
            _approxLng: coords.lng,
          };

      const map = mapRef.current?.getMap();
      if (!map) {
        showPopupProject(popupProject);
        return;
      }

      const currentCenter = map.getCenter();
      const currentZoom = map.getZoom();
      const distanceKm = getDistanceKm(
        { lat: currentCenter.lat, lng: currentCenter.lng },
        coords,
      );
      const isNearbySelection = distanceKm <= NEARBY_PROJECT_FOCUS_KM;

      setPopupProject(null);
      setClusterPopup(null);
      setProvinceSummary(null);
      map.once("moveend", () => {
        showPopupProject(popupProject);
      });

      if (isNearbySelection) {
        map.easeTo({
          center: [coords.lng, coords.lat],
          zoom: Math.max(nextZoom, currentZoom),
          duration: 1100,
          offset: PROJECT_FOCUS_OFFSET,
          easing: easeInOutCubic,
          essential: true,
        });
        return;
      }

      map.flyTo({
        center: [coords.lng, coords.lat],
        zoom: nextZoom,
        offset: PROJECT_FOCUS_OFFSET,
        speed: 1,
        curve: 1.2,
        maxDuration: 1800,
        easing: easeInOutCubic,
        essential: true,
      });
    },
    [showPopupProject, t, toast],
  );

  /* -- Map click handler with AbortController timeout -------- */
  const handleMapClick = useCallback(
    async (e: maplibregl.MapMouseEvent) => {
      const provinceFeature = getProvinceFeatureAtPoint(e);
      if (!canEditGeo && provinceFeature) {
        setPopupProject(null);
        setClusterPopup(null);
        setProvinceSummary(
          buildProvinceSummary(
            provinceFeature.province,
            e.lngLat.lng,
            e.lngLat.lat,
          ),
        );
        return;
      }

      if (!canEditGeo) return;
      const { lng, lat } = e.lngLat;
      setClusterPopup(null);
      setProvinceSummary(null);
      setClickedPos([lat, lng]);
      setGeoModal(true);
      setGeoAddress("");
      setGeoMunicipality("");
      setGeoBarangay("");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        const res = await fetch(
          `/api/geo/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
          { signal: controller.signal },
        );
        clearTimeout(timeoutId);
        const data = await res.json();
        if (data.displayName) {
          setGeoAddress(data.displayName);
          setGeoMunicipality(data.municipality || "");
          setGeoBarangay(data.barangay || "");
        }
      } catch {
        clearTimeout(timeoutId);
      }
    },
    [buildProvinceSummary, canEditGeo, getProvinceFeatureAtPoint],
  );

  const handleMapMouseMove = useCallback(
    (e: maplibregl.MapMouseEvent) => {
      if (canEditGeo) return;
      const provinceFeature = getProvinceFeatureAtPoint(e);
      setHoveredProvince(provinceFeature?.province ?? null);
    },
    [canEditGeo, getProvinceFeatureAtPoint],
  );

  const handleMapMouseLeave = useCallback(() => {
    setHoveredProvince(null);
  }, []);

  const handleGeoTagSaved = useCallback(() => {
    setGeoModal(false);
    setClickedPos(null);
    setPopupProject(null);
    void onRefreshProjects?.();
  }, [onRefreshProjects]);

  const handleReviewGeo = useCallback(
    async (
      project: MapProjectWithApprox,
      status: GeoReviewStatus,
      notes: string,
    ) => {
      setReviewSavingProjectId(project.id);
      try {
        const res = await fetch("/api/geo/review", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: project.id,
            status,
            notes,
          }),
        });

        if (!res.ok) throw new Error("Failed to save geo review");

        const updated = await res.json();
        setPopupProject({
          ...project,
          geoReviewStatus: updated.geoReviewStatus,
          geoReviewedAt: updated.geoReviewedAt,
          geoReviewedBy: updated.geoReviewedBy,
          geoReviewNotes: updated.geoReviewNotes,
        });
        toast({ title: t("map.geoReviewSaved") });
        void onRefreshProjects?.();
      } catch {
        toast({
          title: t("map.geoReviewSaveFailed"),
          variant: "destructive",
        });
      } finally {
        setReviewSavingProjectId(null);
      }
    },
    [onRefreshProjects, t, toast],
  );

  /* --------------------------------------------------------- */
  /*                        RENDER                              */
  /* --------------------------------------------------------- */

  return (
    <PageLayout
      header={{
        title: t("nav.map"),
        description: t("map.description"),
        actions: canExportGeo ? (
          <Button variant="outline" size="sm" className="h-9" asChild>
            <a href="/api/export/geo" download>
              <Download className="mr-2 h-4 w-4" />
              Export Excel
            </a>
          </Button>
        ) : undefined,
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      kpiCards={[
        {
          title: t("map.totalFiltered"),
          value: filtered.length,
          icon: FolderOpen,
          ...KPI_COLORS.total,
        },
        {
          title: t("map.geoTagged"),
          value: geoTagged.length,
          icon: MapPin,
          ...KPI_COLORS.success,
        },
        {
          title: t("map.approxLocation"),
          value: approxProjects.length,
          icon: MapPin,
          ...KPI_COLORS.warning,
        },
        {
          title: t("map.missingCoords"),
          value: missingCoordinateCount,
          icon: X,
          ...KPI_COLORS.error,
        },
        {
          title: t("map.ongoing"),
          value: filtered.filter((p) => p.status === "ONGOING").length,
          icon: Activity,
          ...KPI_COLORS.info,
        },
      ]}
    >
      {/* -- Filters & Search ---------------------------------- */}
      <DataTableFilters
        search={searchText}
        onSearchChange={(value) => setSearchText(value)}
        onSearch={(value) => {
          setSearchText(value ?? searchText);
          const q = (value ?? searchText).toLowerCase().trim();
          if (q) {
            const matches = projects.filter(
              (p) =>
                p.cestCode.toLowerCase().includes(q) ||
                p.title.toLowerCase().includes(q),
            );
            if (matches.length === 1) {
              handleFlyToProject(matches[0]);
            }
          }
        }}
        showFilters={filtersOpen}
        onToggleFilters={() => setFiltersOpen(!filtersOpen)}
        searchPlaceholder={t("map.searchPlaceholder")}
        hasActiveFilters={activeFilterCount > 0}
        onClearFilters={clearAllFilters}
        filterContent={
          <>
            <FilterField label={t("projects.province")}>
              <Select
                value={filterProvince || "all"}
                onValueChange={(v) => setFilterProvince(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("dashboard.filters.filterByProvince")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dashboard.filters.allProvinces")}
                  </SelectItem>
                  {provinces.map((p) => (
                    <SelectItem key={p} value={p}>
                      {provinceLabels[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("map.municipality")}>
              <Select
                value={filterMunicipality || "all"}
                onValueChange={(v) =>
                  setFilterMunicipality(v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("map.filterByMunicipality")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("map.allMunicipalities")}
                  </SelectItem>
                  {uniqueMunicipalities.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("map.projectType")}>
              <Select
                value={filterFundSource || "all"}
                onValueChange={(v) => setFilterFundSource(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("map.filterByProjectType")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("map.allProjectTypes")}
                  </SelectItem>
                  {uniqueFundSources.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.filters.cestEntryPoint")}>
              <Select
                value={filterEntryPoint || "all"}
                onValueChange={(v) => setFilterEntryPoint(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByCestEntryPoint")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allCestEntryPoints")}
                  </SelectItem>
                  {ENTRY_POINT_OPTIONS.map((ep) => (
                    <SelectItem key={ep.key} value={ep.key}>
                      {ep.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("common.status")}>
              <Select
                value={filterStatus || "all"}
                onValueChange={(v) => setFilterStatus(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("dashboard.filters.filterByStatus")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dashboard.filters.allStatuses")}
                  </SelectItem>
                  {projectStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("map.geoReview")}>
              <Select
                value={filterGeoReviewStatus || "all"}
                onValueChange={(v) =>
                  setFilterGeoReviewStatus(v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("map.filterByGeoReview")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("map.allGeoReviews")}</SelectItem>
                  {GEO_REVIEW_STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status.value} value={status.value}>
                      {status.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("map.yearFrom")}>
              <Select
                value={yearFrom || "all"}
                onValueChange={(v) => setYearFrom(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("map.chooseStartYear")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("map.yearFrom")}</SelectItem>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("map.yearTo")}>
              <Select
                value={yearTo || "all"}
                onValueChange={(v) => setYearTo(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("map.chooseEndYear")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("map.yearTo")}</SelectItem>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
          </>
        }
      >
        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {t("map.clear")} ({activeFilterCount})
          </Button>
        )}
      </DataTableFilters>

      {/* -- THE MAP ------------------------------------------- */}
      <MapErrorBoundary>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <DataTableCard>
            <div className="relative min-h-[420px] overflow-hidden rounded-lg border sm:min-h-[500px] lg:h-[70vh]">
              {/* Loading overlay while tiles load */}
              {!mapLoaded && (
                <Skeleton className="absolute inset-0 z-10 h-full w-full rounded-lg bg-muted/50" />
              )}

              <Map
                key={mapLayer}
                ref={mapRef}
                {...viewState}
                onMove={handleMapMove}
                onMoveEnd={handleMoveEnd}
                onClick={handleMapClick}
                onMouseMove={handleMapMouseMove}
                onMouseLeave={handleMapMouseLeave}
                onLoad={handleMapLoad}
                onIdle={handleMapIdle}
                mapStyle={currentMapStyle}
                styleDiffing={false}
                attributionControl={ATTRIBUTION_CONTROL_OPTS as any}
                cursor={
                  !canEditGeo && hoveredProvince
                    ? "pointer"
                    : canEditGeo
                      ? "crosshair"
                      : "grab"
                }
              >
                <NavigationControl position="top-left" />
                <GeolocateControl position="bottom-right" trackUserLocation />
                <ScaleControl position="bottom-left" />
                <FullscreenControl position="top-left" />

                {/* Province boundary overlays */}
                {enrichedGeoJsonData && (
                  <Source
                    id="provinces"
                    type="geojson"
                    data={enrichedGeoJsonData}
                  >
                    {/* Per-province fill */}
                    <Layer
                      id="province-fill"
                      type="fill"
                      paint={{
                        "fill-color": [
                          "interpolate",
                          ["linear"],
                          ["coalesce", ["get", "heatValue"], 0],
                          0,
                          "#e2e8f0",
                          provinceHeatMax * 0.33,
                          "#93c5fd",
                          provinceHeatMax * 0.66,
                          "#fbbf24",
                          provinceHeatMax,
                          "#ef4444",
                        ] as any,
                        "fill-opacity": [
                          "case",
                          [">", ["coalesce", ["get", "heatValue"], 0], 0],
                          0.42,
                          0.12,
                        ] as any,
                      }}
                    />
                    {/* Province outline */}
                    <Layer
                      id="province-line"
                      type="line"
                      paint={{
                        "line-color": "#0f172a",
                        "line-width": 2,
                        "line-opacity": 0.65,
                      }}
                    />
                    {/* Labels are rendered as DOM markers below because raster-only
                      styles do not provide glyphs for symbol layers. */}
                  </Source>
                )}

                {provinceLabelMarkers.map((label) => (
                  <MapMarker
                    key={`province-label-${label.province}`}
                    longitude={label.longitude}
                    latitude={label.latitude}
                    anchor="center"
                  >
                    <button
                      type="button"
                      className="pointer-events-auto rounded-md border border-slate-900/20 bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-900 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-white/20 dark:bg-slate-900/85 dark:text-white dark:hover:bg-slate-900"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPopupProject(null);
                        setClusterPopup(null);
                        setProvinceSummary(
                          buildProvinceSummary(
                            label.province,
                            label.longitude,
                            label.latitude,
                          ),
                        );
                      }}
                      title={`${provinceLabels[label.province] ?? label.province} - ${label.projects} projects`}
                    >
                      {provinceLabels[label.province] ?? label.province}
                      <span className="ml-1 text-muted-foreground">
                        {label.projects}
                      </span>
                    </button>
                  </MapMarker>
                ))}

                {/* Cluster + single markers */}
                {clusters.map((feature) => {
                  const [lng, lat] = feature.geometry.coordinates;
                  const props = feature.properties as any;

                  if (props.cluster) {
                    const ongoingCount = Number(props.ongoingCount || 0);

                    return (
                      <ClusterMarker
                        key={`cluster-${props.cluster_id}`}
                        longitude={lng}
                        latitude={lat}
                        pointCount={props.point_count}
                        hasOngoing={ongoingCount > 0}
                        onClick={() => {
                          const leaves = supercluster.getLeaves(
                            props.cluster_id,
                            MAX_CLUSTER_POPUP_PROJECTS,
                          );
                          const clusterProjects = leaves.map(
                            (l) => l.properties.project,
                          );
                          setPopupProject(null);
                          setProvinceSummary(null);
                          setClusterPopup({
                            longitude: lng,
                            latitude: lat,
                            projects: clusterProjects,
                            clusterId: props.cluster_id,
                            totalProjects: props.point_count,
                            ongoingCount,
                          });
                        }}
                      />
                    );
                  }

                  const project = props.project;
                  return (
                    <ProjectMarker
                      key={project.id}
                      project={project}
                      onClick={() => handleFlyToProject(project)}
                    />
                  );
                })}

                {/* Approx-location markers */}
                {visibleApproxProjects.map(({ project, coords }) => (
                  <ApproxMarker
                    key={`approx-${project.id}`}
                    project={project}
                    coords={coords}
                    onClick={() => handleFlyToProject(project)}
                  />
                ))}

                {/* Popup for selected project */}
                {popupProject &&
                  (popupProject.latitude != null ||
                    popupProject._approxLat != null) && (
                    <ProjectPopup
                      project={popupProject}
                      canReviewGeo={canEditGeo}
                      reviewSaving={reviewSavingProjectId === popupProject.id}
                      onClose={() => setPopupProject(null)}
                      onReviewGeo={(status, notes) =>
                        handleReviewGeo(popupProject, status, notes)
                      }
                    />
                  )}

                {clusterPopup && (
                  <ClusterPopup
                    longitude={clusterPopup.longitude}
                    latitude={clusterPopup.latitude}
                    projects={clusterPopup.projects}
                    totalProjects={clusterPopup.totalProjects}
                    ongoingCount={clusterPopup.ongoingCount}
                    onClose={() => setClusterPopup(null)}
                    onZoom={() => {
                      const zoom = supercluster.getClusterExpansionZoom(
                        clusterPopup.clusterId,
                      );
                      setClusterPopup(null);
                      mapRef.current?.flyTo({
                        center: [clusterPopup.longitude, clusterPopup.latitude],
                        zoom,
                        duration: 500,
                      });
                    }}
                    onSelectProject={(project) => {
                      setClusterPopup(null);
                      handleFlyToProject(project);
                    }}
                  />
                )}

                {provinceSummary && (
                  <ProvinceSummaryPopup
                    summary={provinceSummary}
                    onClose={() => setProvinceSummary(null)}
                    onZoom={(province) => {
                      setProvinceSummary(null);
                      handleZoomToProvince(province);
                    }}
                  />
                )}

                {/* Clicked pin marker */}
                {clickedPos && (
                  <MapMarker
                    longitude={clickedPos[1]}
                    latitude={clickedPos[0]}
                    anchor="bottom"
                  >
                    <div className="flex flex-col items-center">
                      <MapPin className="h-8 w-8 text-red-500 drop-shadow-lg" />
                    </div>
                  </MapMarker>
                )}
              </Map>

              {/* -- Overlay controls -------------------------------- */}
              <div className="absolute left-2 right-2 top-14 z-10 sm:left-12 sm:right-auto sm:top-2 sm:w-72">
                <SearchAutocomplete
                  projects={projects}
                  value={mapSearchText}
                  onChange={setMapSearchText}
                  onSelectProject={handleFlyToProject}
                />
              </div>

              <MapLayerSwitcher
                mapLayer={mapLayer}
                onLayerChange={(v) => {
                  setMapLoaded(false);
                  setMapLayer(v as any);
                }}
              />

              <MapLegend />

              {/* -- Geo-tag modal ----------------------------------- */}
              {geoModal && clickedPos && canEditGeo && (
                <GeoTagModal
                  clickedPos={clickedPos}
                  projects={projects}
                  geoAddress={geoAddress}
                  geoMunicipality={geoMunicipality}
                  geoBarangay={geoBarangay}
                  onMunicipalityChange={setGeoMunicipality}
                  onBarangayChange={setGeoBarangay}
                  onClose={() => {
                    setGeoModal(false);
                    setClickedPos(null);
                  }}
                  onSaved={handleGeoTagSaved}
                />
              )}
            </div>
          </DataTableCard>

          <div className="flex min-h-0 min-w-0 max-w-full flex-col gap-4 xl:h-[70vh]">
            <DataTableCard className="shrink-0">
              <div className="space-y-1.5 p-2">
                <div className="grid grid-cols-[auto_4.5rem_minmax(5.75rem,1fr)_1.75rem] items-center gap-2">
                  <div className="text-sm font-semibold">
                    {t("map.timeline")}
                  </div>
                  <Input
                    type="number"
                    min={minYear}
                    max={maxYear}
                    value={animationYear}
                    onChange={(e) => setAnimationYear(parseInt(e.target.value))}
                    className="h-7 px-2 text-xs"
                    disabled={isAnimating}
                    aria-label={t("map.timelineYear")}
                  />
                  <Select
                    value={animationSpeed.toString()}
                    onValueChange={(v) => setAnimationSpeed(parseInt(v))}
                  >
                    <SelectTrigger className="h-7 px-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="500">{t("map.fast")}</SelectItem>
                      <SelectItem value="1000">{t("map.normal")}</SelectItem>
                      <SelectItem value="2000">{t("map.slow")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="h-7 w-7 shrink-0 p-0"
                    variant={isAnimating ? "destructive" : "outline"}
                    onClick={() => setIsAnimating(!isAnimating)}
                    title={isAnimating ? t("map.stop") : t("map.play")}
                    aria-label={isAnimating ? t("map.stop") : t("map.play")}
                  >
                    {isAnimating ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>

                <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2">
                  <span className="text-[10px] leading-none text-muted-foreground">
                    {minYear}
                  </span>
                  <Input
                    type="range"
                    min={minYear}
                    max={maxYear}
                    value={animationYear}
                    onChange={(e) => setAnimationYear(parseInt(e.target.value))}
                    className="h-5 w-full"
                    disabled={isAnimating}
                    aria-label={t("map.timelineYearRange")}
                  />
                  <span className="text-right text-[10px] leading-none text-muted-foreground">
                    {maxYear}
                  </span>
                </div>
              </div>
            </DataTableCard>

            <DataTableCard className="h-[60vh] min-h-0 flex-1 overflow-hidden p-0 xl:h-auto [&>div]:h-full">
              <VisibleProjectsPanel
                visibleProjects={visibleProjects}
                totalFiltered={filtered.length}
                geoTaggedCount={geoTagged.length}
                approxCount={approxProjects.length}
                missingCount={missingCoordinateCount}
                heatMetric={provinceHeatMetric}
                onHeatMetricChange={setProvinceHeatMetric}
                onSelectProject={handleFlyToProject}
              />
            </DataTableCard>
          </div>
        </div>
      </MapErrorBoundary>
    </PageLayout>
  );
}

/* -- Public export ------------------------------------------- */

export function MapClient(props: MapClientProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) {
    return (
      <div className="space-y-6 p-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-[70vh] w-full rounded-xl" />
      </div>
    );
  }
  return <MapClientInner {...props} />;
}
